import { commonThresholds } from './config.js';
import { login } from './auth.js';
import { runUserScenario } from './workflows.js';

export const options = {
  stages: [
    { duration: '2m', target: 50 },  // Ramp-up dari 0 ke 50 VU dalam 2 menit
    { duration: '5m', target: 50 },  // Tahan beban di 50 VU selama 5 menit
    { duration: '30s', target: 0 },  // Ramp-down ke 0 VU
  ],
  thresholds: commonThresholds,
};

export function setup() {
  const token = login();
  return { token };
}

export default function (data) {
  runUserScenario(data.token);
}
