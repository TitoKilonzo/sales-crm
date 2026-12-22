import { app } from "./app.js";
import { pool } from "./db/client.js";
const port = Number(process.env.PORT ?? 4000);
const server = app.listen(port, () => console.log(`Sales CRM API listening on ${port}`));
async function shutdown() { server.close(); await pool.end(); process.exit(0); }
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
