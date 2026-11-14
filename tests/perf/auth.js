import http from 'k6/http';
import { check } from 'k6';
import { config, enforceSafetyCheck, getPublicHeaders } from './config.js';

export function login() {
  enforceSafetyCheck();

  const loginUrl = `${config.baseUrl}/api/auth/login`;
  const payload = JSON.stringify({
    username: config.username,
    password: config.password,
  });

  const res = http.post(loginUrl, payload, getPublicHeaders());

  const ok = check(res, {
    'login status is 200': (r) => r.status === 200,
    'login returns valid json': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body && typeof body.token === 'string' && body.token.length > 0;
      } catch {
        return false;
      }
    },
  });

  if (!ok) {
    throw new Error(
      `Login failed for user "${config.username}" at ${loginUrl}. Status: ${res.status}. Body: ${res.body}`
    );
  }

  const data = JSON.parse(res.body);
  return data.token;
}
