require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./src/models/User');
const { assertSafeMongoUri, UnsafeMongoUriError } = require('./src/config/database');

const MONGODB_URI = process.env.MONGODB_URI;

// Sample organizer/staff coordinator data using actual TCE clubs
const organizerData = [
  {
    name: "Dr. Rajesh Kumar",
    email: "rajesh.kumar@tce.edu",
    role: "organizer",
    department: "AI Consortium",
    registerNumber: "STAFF001"
  },
  {
    name: "Prof. Priya Sharma",
    email: "priya.sharma@tce.edu",
    role: "organizer",
    department: "Algo Geeks Club",
    registerNumber: "STAFF002"
  },
  {
    name: "Dr. Arun Patel",
    email: "arun.patel@tce.edu",
    role: "organizer",
    department: "Andhadhi - Music Club",
    registerNumber: "STAFF003"
  },
  {
    name: "Ms. Lakshmi Nair",
    email: "lakshmi.nair@tce.edu",
    role: "organizer",
    department: "IoT Club",
    registerNumber: "STAFF004"
  },
  {
    name: "Prof. Vikram Singh",
    email: "vikram.singh@tce.edu",
    role: "organizer",
    department: "App Development Club",
    registerNumber: "STAFF005"
  },
  {
    name: "Dr. Meera Reddy",
    email: "meera.reddy@tce.edu",
    role: "organizer",
    department: "AR/VR Club",
    registerNumber: "STAFF006"
  },
  {
    name: "Prof. Suresh Iyer",
    email: "suresh.iyer@tce.edu",
    role: "organizer",
    department: "Anglophile Lounge",
    registerNumber: "STAFF007"
  },
  {
    name: "Ms. Anjali Verma",
    email: "anjali.verma@tce.edu",
    role: "organizer",
    department: "All About Art",
    registerNumber: "STAFF008"
  },
  {
    name: "Dr. Karthik Raman",
    email: "karthik.raman@tce.edu",
    role: "organizer",
    department: "Anything for Dance (AFD)",
    registerNumber: "STAFF009"
  },
  {
    name: "Prof. Divya Menon",
    email: "divya.menon@tce.edu",
    role: "organizer",
    department: "Book Readers Club",
    registerNumber: "STAFF010"
  },
  {
    name: "Dr. Ashwin Kumar",
    email: "ashwin.kumar@tce.edu",
    role: "organizer",
    department: "Cinemates",
    registerNumber: "STAFF011"
  },
  {
    name: "Ms. Kavitha Suresh",
    email: "kavitha.suresh@tce.edu",
    role: "organizer",
    department: "Ascenders - Aerial Vehicle Club",
    registerNumber: "STAFF012"
  }
];

async function seedOrganizers() {
  try {
    const password = process.env.ORGANIZER_PASSWORD;
    if (!password || password.length < 6) {
      console.error('Set ORGANIZER_PASSWORD (minimum 6 characters).');
      process.exit(1);
    }
    const mongoUri = assertSafeMongoUri(MONGODB_URI);
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB');

    // Optional: Clear existing organizers
    const shouldClear = process.argv.includes('--clear');
    if (shouldClear) {
      await User.deleteMany({ role: 'organizer' });
      console.log('🗑️  Cleared existing organizers');
    }

    // Hash passwords and create organizers
    const organizersToCreate = await Promise.all(
      organizerData.map(async (org) => {
        const hashedPassword = await bcrypt.hash(password, 10);
        return {
          ...org,
          password: hashedPassword,
          year: '' // Staff don't have year
        };
      })
    );

    // Create organizers
    const createdOrganizers = await User.insertMany(organizersToCreate);
    console.log(`\n✅ Successfully created ${createdOrganizers.length} staff coordinators (TCE Club Coordinators)\n`);

    process.exit(0);
  } catch (error) {
    console.error(error instanceof UnsafeMongoUriError ? error.message : 'Seed failed');
    process.exit(1);
  }
}

// Run the seed function
seedOrganizers();
