require("dotenv").config();

const express = require("express");
const cors = require("cors");
const multer = require("multer");
const Tesseract = require("tesseract.js");
const pdfParse = require("pdf-parse");
const { Pool } = require("pg");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { v4: uuidv4 } = require("uuid");

const app = express();
const PORT = process.env.PORT || 5050;
const SECRET = process.env.JWT_SECRET;

app.use(cors());
app.use(express.json());

const upload = multer({ storage: multer.memoryStorage() });

/* ✅ DATABASE CONNECT */
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

/* ✅ CREATE TABLES */
pool.query(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  password TEXT
);

CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  userid TEXT,
  name TEXT,
  company TEXT,
  logo TEXT
);
`).then(() => console.log("✅ Tables ready"));

/* ✅ AUTH MIDDLEWARE */
function auth(req, res, next) {
  const token = req.headers.authorization;
  if (!token) return res.status(401).json({ error: "No token" });

  try {
    const decoded = jwt.verify(token, SECRET);
    req.userId = decoded.id;
    next();
  } catch {
    res.status(401).json({ error: "Invalid token" });
  }
}

/* ✅ REGISTER */
app.post("/api/register", async (req, res) => {
  const { email, password } = req.body;

  const hashed = await bcrypt.hash(password, 10);
  const id = uuidv4();

  await pool.query(
    "INSERT INTO users (id, email, password) VALUES ($1, $2, $3)",
    [id, email, hashed]
  );

  res.json({ message: "User created" });
});

/* ✅ LOGIN */
app.post("/api/login", async (req, res) => {
  const { email, password } = req.body;

  const result = await pool.query(
    "SELECT * FROM users WHERE email = $1",
    [email]
  );

  const user = result.rows[0];

  if (!user) return res.status(400).json({ error: "User not found" });

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(400).json({ error: "Invalid password" });

  const token = jwt.sign({ id: user.id }, SECRET);
  res.json({ token });
});

/* ✅ SAVE CLIENT */
app.post("/api/clients", auth, async (req, res) => {
  const { name, company, logo } = req.body;

  await pool.query(
    "INSERT INTO clients (id, userid, name, company, logo) VALUES ($1, $2, $3, $4, $5)",
    [uuidv4(), req.userId, name, company, logo]
  );

  res.json({ message: "Client saved" });
});

/* ✅ GET CLIENTS */
app.get("/api/clients", auth, async (req, res) => {
  const result = await pool.query(
    "SELECT * FROM clients WHERE userid = $1",
    [req.userId]
  );

  res.json(result.rows);
});

/* ✅ ANALYSIS ENGINE */
function analyzeText(text) {
  const lower = text.toLowerCase();
  const findings = [];

  if (lower.includes("mfa")) {
    findings.push({
      id: "mfa",
      issue: "MFA missing",
      severity: "High",
      priority: 3,
      timelineDays: 7,
      estimatedPrice: 3000
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: "default",
      issue: "General Review Required",
      severity: "Medium",
      priority: 2,
      timelineDays: 10,
      estimatedPrice: 2000
    });
  }

  findings.sort((a, b) => b.priority - a.priority);
  return findings;
}

/* ✅ FILE ANALYSIS */
app.post("/api/analyze-file", upload.single("file"), async (req, res) => {
  let text = "";
  const name = req.file.originalname.toLowerCase();

  if (name.endsWith(".png") || name.endsWith(".jpg")) {
    const ocr = await Tesseract.recognize(req.file.buffer, "eng");
    text = ocr.data.text;
  } else if (name.endsWith(".pdf")) {
    const parsed = await pdfParse(req.file.buffer);
    text = parsed.text;
  }

  const findings = analyzeText(text);

  res.json({
    extractedText: text,
    findings,
    summary: {
      estimatedTotal: findings.reduce((a, b) => a + b.estimatedPrice, 0)
    }
  });
});

/* ✅ HEALTH */
app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

/* ✅ START */
app.listen(PORT, () => {
  console.log("✅ Server running on port " + PORT);
});