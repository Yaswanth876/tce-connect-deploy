require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./src/models/User');
const { assertSafeMongoUri, UnsafeMongoUriError } = require('./src/config/database');

const createAdminUser = async () => {
  try {
    const password = process.env.ADMIN_PASSWORD;
    if (!password || password.length < 6) {
      console.error('Set ADMIN_PASSWORD (minimum 6 characters).');
      process.exit(1);
    }
    const mongoUri = assertSafeMongoUri(process.env.MONGODB_URI);
    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB');

    // Check if admin already exists
    const existingAdmin = await User.findOne({ email: 'admin@tce.edu' });
    
    if (existingAdmin) {
      console.log('Admin user already exists!');
      process.exit(0);
    }

    // Create admin user
    const hashedPassword = await bcrypt.hash(password, 10);
    
    const adminUser = new User({
      name: 'Admin',
      email: 'admin@tce.edu',
      password: hashedPassword,
      role: 'admin',
      department: 'Administration',
      year: '',
      registerNumber: 'ADMIN001'
    });

    await adminUser.save();

    console.log('✅ Admin user created successfully!');
    console.log('-----------------------------------');
    console.log('-----------------------------------');
    console.log('⚠️  Please change the password after first login!');

    process.exit(0);
  } catch (error) {
    console.error(error instanceof UnsafeMongoUriError ? error.message : 'Seed failed');
    process.exit(1);
  }
};

createAdminUser();
