import { createApi } from "./app";
import { initializeDatabase } from "./db";
import { accountSettings, storageSettings } from "./environment";
import { connectPostgres } from "./storage/postgres";
import { connectR2 } from "./storage/r2";
import { cloudArchive } from "./storage/cloud";
import { createDirectory } from "./identity/directory";

export async function createServerApp(env: NodeJS.ProcessEnv) {
  const site = accountSettings(env);
  const store = storageSettings(env);
  const db = connectPostgres(env.DATABASE_URL!);
  const objects = connectR2(store);
  const avatars = store.avatars ? connectR2({ ...store, bucket: store.avatars.bucket }) : undefined;
  async function close() {
    objects.close();
    avatars?.close();
    await db.close();
  }
  try {
    await initializeDatabase(db.pg, site.secret);
    const directory = createDirectory(site, db.pg);
    const archive = cloudArchive(db.pg, store, objects, avatars);
    const app = await createApi(directory, archive, env.MARKAI_TRUST_PROXY === "1");
    app.addHook("onClose", close);
    return app;
  } catch (error) {
    await close();
    throw error;
  }
}
