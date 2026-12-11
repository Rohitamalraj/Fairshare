// Loaded before every test file: tests never touch the real database.
process.env.DATABASE_PATH = ':memory:'
