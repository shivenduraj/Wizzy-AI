/**
 * One-time script to copy local MongoDB collections (users, aihistories, presets)
 * to your MongoDB Atlas cluster.
 *
 * Usage:
 *   ATLAS_URI="mongodb+srv://<user>:<password>@wizzyai.iyl7bdx.mongodb.net/wizzy_ai?retryWrites=true&w=majority" node scripts/migrateLocalToAtlas.js
 */
require('dotenv').config();
const mongoose = require('mongoose');

const LOCAL_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/nexora_ai';
const ATLAS_URI = process.env.ATLAS_URI;

if (!ATLAS_URI) {
  console.error('Error: Please provide ATLAS_URI environment variable.');
  process.exit(1);
}

async function migrate() {
  const localConn = await mongoose.createConnection(LOCAL_URI).asPromise();
  const atlasConn = await mongoose.createConnection(ATLAS_URI).asPromise();

  const collections = ['users', 'aihistories', 'presets'];

  for (const name of collections) {
    const docs = await localConn.db.collection(name).find({}).toArray();
    if (docs.length === 0) {
      console.log(`${name}: 0 local documents, skipping.`);
      continue;
    }

    let inserted = 0;
    for (const doc of docs) {
      const exists = await atlasConn.db.collection(name).findOne({ _id: doc._id });
      if (!exists) {
        await atlasConn.db.collection(name).insertOne(doc);
        inserted += 1;
      }
    }
    console.log(`${name}: migrated ${inserted} / ${docs.length} documents.`);
  }

  await localConn.close();
  await atlasConn.close();
  console.log('Migration complete!');
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
