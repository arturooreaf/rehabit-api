import app from "./app";
import { env } from "./common/config/env";
import { logger } from "./common/logger";

app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, "Server listening");
});
