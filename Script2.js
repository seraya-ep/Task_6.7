import http from 'k6/http';
import { check, sleep } from 'k6';

// ---------- CONFIG ----------
export const options = {
  vus: 3,          // N пользователей
  iterations: 3,   // каждый выполнит сценарий 1 раз
};

const baseUrl = 'http://webtours.load-test.ru:1080';

// CSV
const csvData = open('./jmeter_test_users.csv')
  .split('\n')
  .filter(line => line.trim() !== '')
  .map(line => line.split(',').map(x => x.trim()));

// ---------- HELPERS ----------
function extract(name, body) {
  const re = new RegExp(`name="${name}"\\s+value="([^"]*)"`, 'i');
  const match = body.match(re);
  return match ? match[1] : '';
}

function extractFlight(body) {
  const match = body.match(/name="outboundFlight"\s+value="([^"]+)"/i);
  return match ? match[1] : '';
}

// ---------- MAIN ----------
export default function () {
  const user = csvData[(__VU - 1) % csvData.length];
  const username = user[0];
  const password = user[1];

  // 1️⃣ Open WebTours
  let res = http.get(`${baseUrl}/WebTours/`);
  let userSession = extract('userSession', res.body);

  // 2️⃣ Login (как в твоём JMeter)
  res = http.post(`${baseUrl}/cgi-bin/login.pl`, {
    username: username,
    password: password,
    'login.x': '0',
    'login.y': '0',
    JSFormSubmit: 'off',
    userSession: userSession,
  });

  check(res, {
    'login success': (r) => r.status === 200 || r.status === 302,
  });

  // 3️⃣ Открыть Flights страницу
  res = http.get(`${baseUrl}/cgi-bin/welcome.pl?page=search`);
  userSession = extract('userSession', res.body);

  // 4️⃣ Find Flight (из твоего скрина)
  res = http.post(`${baseUrl}/cgi-bin/reservations.pl`, {
    returnDate: '02/26/2026',
    seatType: 'Coach',
    seatPref: 'None',
    numPassengers: '1',
    '.cgifields': 'roundtrip,seatType,seatPref',
    arrive: 'London',
    'findFlights.y': '9',
    departDate: '02/25/2026',
    'findFlights.x': '52',
    advanceDiscount: '0',
    depart: 'Denver',
  });

  check(res, {
    'flights found': (r) => r.status === 200,
  });

  // 5️⃣ Выбор рейса (Payment Details)
  const outboundFlight = extractFlight(res.body);

  res = http.post(`${baseUrl}/cgi-bin/reservations.pl`, {
    outboundFlight: outboundFlight,
    numPassengers: '1',
    advanceDiscount: '0',
    seatType: 'Coach',
    seatPref: 'None',
    'reserveFlights.x': '11',
    'reserveFlights.y': '37',
  });

  check(res, {
    'payment page opened': (r) => r.status === 200,
  });

  // 6️⃣ Purchase (из твоего скрина)
  res = http.post(`${baseUrl}/cgi-bin/reservations.pl`, {
    firstName: 'Test',
    lastName: `User${__VU}`,
    address1: 'Street',
    address2: 'City',
    pass1: username,
    creditCard: '12345678',
    expDate: '12/30',
    numPassengers: '1',
    seatType: 'Coach',
    seatPref: 'None',
    outboundFlight: outboundFlight,
    advanceDiscount: '0',
    JSFormSubmit: 'off',
    'buyFlights.x': '1',
    'buyFlights.y': '1',
  });

  check(res, {
    'ticket purchased': (r) =>
      r.status === 200 &&
      (r.body.includes('Invoice') || r.body.includes('Flight Reservation')),
  });

  // 7️⃣ Проверка — билет есть (Itinerary)
  res = http.get(`${baseUrl}/cgi-bin/welcome.pl?page=itinerary`);

  check(res, {
    'ticket exists': (r) =>
      !r.body.includes('No flights have been reserved'),
  });

  // 8️⃣ Logout
  res = http.get(`${baseUrl}/cgi-bin/welcome.pl?signOff=1`);

  check(res, {
    'logout success': (r) => r.status === 200 || r.status === 302,
  });

  sleep(1);
}