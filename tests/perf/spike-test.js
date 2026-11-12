import { commonThresholds } from './config.js';
import { login } from './auth.js';
import { runUserScenario } from './workflows.js';

export const options = {
  stages: [
    { duration: '30s', target: 10 },   // Baseline normal: 10 VU
    { duration: '10s', target: 150 },  // Lonjakan mendadak (Spike) ke 150 VU
    { duration: '1m', target: 150 },   // Tahan lonjakan beban tinggi selama 1 menit
    { duration: '10s', target: 10 },   // Penurunan mendadak kembali ke baseline 10 VU
    { duration: '30s', target: 10 },   // Fase pemulihan (recovery) di 10 VU
    { duration: '10s', target: 0 },    // Selesai (ramp-down)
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
