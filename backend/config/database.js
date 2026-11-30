const mongoose = require('mongoose');

/**
 * Connect to MongoDB using Mongoose.
 * Uses MONGO_URI from environment variables.
 */
async function connectDatabase() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error('MONGO_URI is not defined in environment variables.');
  }

  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  if (process.env.NODE_ENV !== 'test') {
    console.log(`MongoDB connected: ${conn.connection.host}`);
  }
  return conn;
}

module.exports = connectDatabase;
