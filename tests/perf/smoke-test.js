import { commonThresholds } from './config.js';
import { login } from './auth.js';
import { runUserScenario } from './workflows.js';

export const options = {
  vus: 1,
  duration: '30s',
  thresholds: commonThresholds,
};

export function setup() {
  const token = login();
  return { token };
}

export default function (data) {
  runUserScenario(data.token);
}
