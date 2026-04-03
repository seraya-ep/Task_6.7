import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 3,
  iterations: 3,
};

const baseUrl = 'http://webtours.load-test.ru:1080';

// CSV
const csvData = open('./jmeter_test_users.csv')
  .split('\n')
  .filter(line => line.trim() !== '')
  .map(line => line.split(',').map(x => x.trim()));

// ---------- helpers ----------
function extract(name, body) {
  const re = new RegExp(`name="${name}"\\s+value="([^"]*)"`, 'i');
  const match = body.match(re);
  return match ? match[1] : '';
}

// 🔥 аналог JSR223: собираем все flightID
function extractFlightIDs(body) {
  const ids = [];
  const re = /name="flightID"\s+value="([^"]+)"/gi;
  let match;

  while ((match = re.exec(body)) !== null) {
    ids.push(match[1]);
  }

  return ids;
}

export default function () {
  const user = csvData[(__VU - 1) % csvData.length];
  const username = user[0];
  const password = user[1];

  // 1️⃣ Open site
  let res = http.get(`${baseUrl}/WebTours/`);
  let userSession = extract('userSession', res.body);

  // 2️⃣ Login
  res = http.post(`${baseUrl}/cgi-bin/login.pl`, {
    username,
    password,
    'login.x': '0',
    'login.y': '0',
    JSFormSubmit: 'off',
    userSession,
  });

  check(res, {
    'login success': (r) => r.status === 200 || r.status === 302,
  });

  // 3️⃣ Itinerary navigation (как у тебя 3 запроса)
  http.get(`${baseUrl}/cgi-bin/welcome.pl?page=itinerary`);
  http.get(`${baseUrl}/cgi-bin/nav.pl?page=menu&in=itinerary`);

  res = http.get(`${baseUrl}/cgi-bin/itinerary.pl`);

  check(res, {
    'itinerary opened': (r) => r.status === 200,
  });

  // 4️⃣ Получаем все билеты
  const flightIDs = extractFlightIDs(res.body);

  // 5️⃣ Cancel All (аналог JSR223)
  if (flightIDs.length > 0) {
    const payload = {
      '.cgifields': '1',
      'removeAllFlights.x': '5',
      'removeAllFlights.y': '0',
    };

    // добавляем все flightID
    flightIDs.forEach((id) => {
      if (!payload.flightID) {
        payload.flightID = [];
      }
      payload.flightID.push(id);
    });

    res = http.post(`${baseUrl}/cgi-bin/itinerary.pl`, payload);

    check(res, {
      'cancel request sent': (r) =>
        r.status === 200 || r.status === 302,
    });
  }

  // 6️⃣ Проверка — билетов больше нет
  res = http.get(`${baseUrl}/cgi-bin/itinerary.pl`);

  check(res, {
    'all tickets cancelled': (r) =>
      r.status === 200 &&
      r.body.includes('No flights have been reserved'),
  });

  // 7️⃣ Logout (как у тебя 2 запроса)
  http.get(`${baseUrl}/cgi-bin/welcome.pl?signOff=1`);
  res = http.get(`${baseUrl}/cgi-bin/nav.pl?in=home`);

  check(res, {
    'logout success': (r) => r.status === 200 || r.status === 302,
  });

  sleep(1);
}