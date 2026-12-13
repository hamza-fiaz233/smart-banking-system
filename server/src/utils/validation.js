const { z } = require('zod');

// Mirror of the CHECK constraints in smartbank.sql
const CNIC_RE = /^[0-9]{5}-[0-9]{7}-[0-9]$/;
const PHONE_RE = /^03[0-9]{2}-[0-9]{7}$/;
const IBAN_RE = /^PK[0-9]{2}[A-Z]{4}[0-9]{16}$/;
const MAX_DOB = '2008-12-31';

const cnic = z.string().regex(CNIC_RE, 'CNIC must look like 35202-1234567-1');
const phone = z.string().regex(PHONE_RE, 'Phone must look like 0300-1234567');
const dob = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine((d) => !Number.isNaN(Date.parse(d)), 'Invalid date')
  .refine((d) => d <= MAX_DOB, `Date of birth must be on or before ${MAX_DOB}`);
const creditScore = z.coerce.number().int().min(300).max(900);

// Money: number or string, max 2 decimals, > 0, kept as an exact string.
const money = z.union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^\d{1,13}(\.\d{1,2})?$/.test(v), 'Amount must be a number with at most 2 decimals')
  .refine((v) => Number(v) > 0, 'Amount must be greater than 0')
  .refine((v) => Number(v) <= 1e12, 'Amount is too large');

const id = z.coerce.number().int().positive();
const trimmed = (min, max, label = 'Value') => z.string().trim().min(min, `${label} is required`).max(max, `${label} is too long`);

module.exports = { z, CNIC_RE, PHONE_RE, IBAN_RE, MAX_DOB, cnic, phone, dob, creditScore, money, id, trimmed };
