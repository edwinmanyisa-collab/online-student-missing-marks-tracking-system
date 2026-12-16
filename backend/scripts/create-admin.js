import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../models.js';

const { MONGODB_URI, ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!MONGODB_URI || !ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
  throw new Error('Set MONGODB_URI, ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD in backend/.env');
}
if (ADMIN_PASSWORD.length < 16) throw new Error('ADMIN_PASSWORD must contain at least 16 characters');

try {
  await mongoose.connect(MONGODB_URI);
  if (await User.exists({ role: 'admin' })) throw new Error('An administrator already exists; use the protected admin tools instead');
  await User.create({ fullName: ADMIN_NAME, email: ADMIN_EMAIL, password: ADMIN_PASSWORD, role: 'admin', isActive: true });
  console.log(`Administrator created for ${ADMIN_EMAIL}`);
} finally {
  await mongoose.disconnect();
}
