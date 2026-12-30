import { migrate, pool } from "../lib/db";
migrate()
  .then(() => console.log("Database is current."))
  .finally(() => pool().end());
