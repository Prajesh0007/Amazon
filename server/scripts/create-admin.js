/**
 * Makes someone an admin: `npm run create-admin -- name@example.com`
 *
 * With `--new-phone` it also forgets their authenticator app, for someone who lost their phone and their backup codes.
 * They connect a new one the next time they sign in.
 *
 * The person signs up on the website first and chooses their own password. No password is
 * ever typed here, stored in the code, or printed.
 */
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const User = require('../models/User');

(async () => {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  if (!email.includes('@')) throw new Error('Usage: npm run create-admin -- name@example.com');
  if (!(await connectDB())) throw new Error('Could not reach the database. Check MONGO_URI.');
  const user = await User.findOneAndUpdate({ email }, { $set: { role: 'admin' }, ...(process.argv.includes('--new-phone') && { $unset: { twoStep: 1, twoStepAt: 1 }, $inc: { tokenVersion: 1 } }) });
  if (!user) throw new Error(`No account uses ${email}. Sign up on the website with that email, then run this again.`);
  console.log(`${email} is now an admin.`);
})()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
