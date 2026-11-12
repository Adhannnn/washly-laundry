import { commonThresholds } from './config.js';
import { login } from './auth.js';
import { runUserScenario } from './workflows.js';

export const options = {
  stages: [
    { duration: '2m', target: 50 },   // Tahap 1: Naik bertahap ke 50 VU
    { duration: '2m', target: 100 },  // Tahap 2: Naik ke 100 VU
    { duration: '2m', target: 150 },  // Tahap 3: Naik ke 150 VU
    { duration: '2m', target: 200 },  // Tahap 4: Capai puncak 200 VU
    { duration: '3m', target: 200 },  // Tahan beban puncak 200 VU
    { duration: '1m', target: 0 },    // Ramp-down pemulihan ke 0 VU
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
