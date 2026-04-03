import http from 'k6/http';
import { check } from 'k6';


const csvData = open('./jmeter_test_users.csv')
  .split('\n')
  .filter(line => line.trim() !== '')
  .map(line => line.split(','));


function randomString(length) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

function randomAlphanumeric(length) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  return Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

function randomNumeric(length) {
  const chars = '0123456789';
  return Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

export const options = {
  vus: 3,
  iterations: 3,
  };

export default function () {
  const user = csvData[(__VU - 1) % csvData.length];

  const username = user[0];
  const password = user[1];
  const passwordConfirm = user[2];

  
  const firstName = randomString(6);
  const lastName = randomString(8);
  const address1 = randomAlphanumeric(10);
  const address2 = randomNumeric(5);

  const payload = {
    username: username,
    password: password,
    passwordConfirm: passwordConfirm,
    firstName: firstName,
    lastName: lastName,
    address1: address1,
    address2: address2,
    'register.x': '71',
    'register.y': '9',
  };

  const params = {
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  };

  const res = http.post(
    'http://webtours.load-test.ru:1080/cgi-bin/login.pl',
    payload,
    params
  );
  if (__VU === 1 && __ITER === 0) {
  console.log(`status: ${res.status}`);
  console.log(`body: ${res.body.substring(0, 300)}`);
  };

  check(res, {
  'status is 200 or 302': (r) => r.status === 200 || r.status === 302,
  'registration page opened': (r) => r.body.includes('User Information'),
  });
}