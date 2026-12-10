import 'dotenv/config';
import { createApp } from './app.js';
import { assertRequiredRuntimeEnv } from './config/env.js';

assertRequiredRuntimeEnv();

const port = Number(process.env.PORT ?? 4000);
const app = createApp();

app.listen(port, () => {
  console.log(`Backend listening on http://localhost:${port}`);
});
