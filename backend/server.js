import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import multer from "multer";
import path from "path";
import fs from "fs";
import db from "./db.js";

const app = express();
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key-change-in-production";

// File upload configuration
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const dir = './uploads/documents';
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        cb(null, dir);
    },
    filename: (req, file, cb) => {
        const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1E9)}${path.extname(file.originalname)}`;
        cb(null, uniqueName);
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|pdf|doc|docx/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        if (extname && mimetype) {
            return cb(null, true);
        }
        cb(new Error('Only images and documents are allowed'));
    }
});

// ==========================================
// MIDDLEWARE - Authentication
// ==========================================
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Access token required' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: 'Invalid token' });
        req.user = user;
        next();
    });
};

// Middleware to check role
const authorizeRole = (...roles) => {
    return (req, res, next) => {
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ error: 'Insufficient permissions' });
        }
        next();
    };
};

// ==========================================
// AUTHENTICATION ROUTES
// ==========================================

// Register user
app.post('/api/auth/register', async (req, res) => {
    const { username, email, password, role, farmer_id } = req.body;
    
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const sql = 'INSERT INTO Users (Username, Email, Password_Hash, Role, Farmer_ID) VALUES (?, ?, ?, ?, ?)';
        
        db.query(sql, [username, email, hashedPassword, role || 'Viewer', farmer_id || null], (err, result) => {
            if (err) {
                if (err.code === 'ER_DUP_ENTRY') {
                    return res.status(400).json({ error: 'Username or email already exists' });
                }
                return res.status(500).json({ error: err.message });
            }
            res.status(201).json({ 
                message: 'User registered successfully', 
                userId: result.insertId 
            });
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Login
app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body;
    
    const sql = 'SELECT * FROM Users WHERE Username = ? AND Is_Active = TRUE';
    db.query(sql, [username], async (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const user = results[0];
        const validPassword = await bcrypt.compare(password, user.Password_Hash);
        
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        // Update last login
        db.query('UPDATE Users SET Last_Login = NOW() WHERE User_ID = ?', [user.User_ID]);
        
        const token = jwt.sign(
            { userId: user.User_ID, username: user.Username, role: user.Role },
            JWT_SECRET,
            { expiresIn: '24h' }
        );
        
        res.json({
            token,
            user: {
                id: user.User_ID,
                username: user.Username,
                email: user.Email,
                role: user.Role,
                farmerId: user.Farmer_ID
            }
        });
    });
});

// Get current user
app.get('/api/auth/me', authenticateToken, (req, res) => {
    const sql = 'SELECT User_ID, Username, Email, Role, Farmer_ID, Last_Login FROM Users WHERE User_ID = ?';
    db.query(sql, [req.user.userId], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: 'User not found' });
        res.json(results[0]);
    });
});

// ==========================================
// FARMER ROUTES (Enhanced)
// ==========================================

// GET all farmers with filters
app.get('/api/farmers', authenticateToken, (req, res) => {
    const { state, city, status, minLand, maxLand, search } = req.query;
    
    let sql = 'SELECT * FROM vw_active_farmers WHERE 1=1';
    const params = [];
    
    if (state) {
        sql += ' AND State = ?';
        params.push(state);
    }
    if (city) {
        sql += ' AND City = ?';
        params.push(city);
    }
    if (status) {
        sql += ' AND Status = ?';
        params.push(status);
    }
    if (minLand) {
        sql += ' AND Land_Size >= ?';
        params.push(minLand);
    }
    if (maxLand) {
        sql += ' AND Land_Size <= ?';
        params.push(maxLand);
    }
    if (search) {
        sql += ' AND (First_Name LIKE ? OR Last_Name LIKE ? OR Email_ID LIKE ?)';
        const searchParam = `%${search}%`;
        params.push(searchParam, searchParam, searchParam);
    }
    
    sql += ' ORDER BY First_Name, Last_Name';
    
    db.query(sql, params, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// POST new farmer
app.post('/api/farmers', authenticateToken, authorizeRole('Admin', 'Manager', 'Officer'), (req, res) => {
    const { First_Name, Last_Name, Email_ID, Date_of_Birth, Gender, Street, City, State, PinCode, Land_Size, Aadhar_Number, PAN_Number } = req.body;
    
    const sql = `INSERT INTO Farmer_Details (First_Name, Last_Name, Email_ID, Date_of_Birth, Gender, Street, City, State, PinCode, Land_Size, Aadhar_Number, PAN_Number) 
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    
    db.query(sql, [First_Name, Last_Name, Email_ID, Date_of_Birth, Gender, Street, City, State, PinCode, Land_Size, Aadhar_Number, PAN_Number], 
    (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ message: 'Farmer added successfully', id: result.insertId });
    });
});

// GET farmer by ID with complete profile
app.get('/api/farmers/:id', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM vw_farmer_complete_profile WHERE Farmer_ID = ?';
    db.query(sql, [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: 'Farmer not found' });
        res.json(results[0]);
    });
});

// UPDATE farmer
app.put('/api/farmers/:id', authenticateToken, authorizeRole('Admin', 'Manager', 'Officer'), (req, res) => {
    const { First_Name, Last_Name, Email_ID, Date_of_Birth, Gender, Street, City, State, PinCode, Land_Size, Status } = req.body;
    
    const sql = `UPDATE Farmer_Details SET First_Name=?, Last_Name=?, Email_ID=?, Date_of_Birth=?, Gender=?, 
                 Street=?, City=?, State=?, PinCode=?, Land_Size=?, Status=? WHERE Farmer_ID=?`;
    
    db.query(sql, [First_Name, Last_Name, Email_ID, Date_of_Birth, Gender, Street, City, State, PinCode, Land_Size, Status, req.params.id], 
    (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Farmer not found' });
        res.json({ message: 'Farmer updated successfully' });
    });
});

// DELETE farmer
app.delete('/api/farmers/:id', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const sql = 'DELETE FROM Farmer_Details WHERE Farmer_ID=?';
    db.query(sql, [req.params.id], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Farmer not found' });
        res.json({ message: 'Farmer deleted successfully' });
    });
});

// GET credit score
app.get('/api/farmers/:id/credit-score', authenticateToken, (req, res) => {
    const sql = 'SELECT calculate_credit_score(?) as credit_score';
    db.query(sql, [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ credit_score: results[0].credit_score });
    });
});

// ==========================================
// ADVANCED SEARCH
// ==========================================
app.post('/api/farmers/search/advanced', authenticateToken, (req, res) => {
    const { name, city, state, minLand, maxLand, cropType, taxStatus, policyStatus } = req.body;
    
    const sql = 'CALL search_farmers(?, ?, ?, ?, ?, ?, ?, ?)';
    db.query(sql, [name || null, city || null, state || null, minLand || null, maxLand || null, 
                   cropType || null, taxStatus || null, policyStatus || null], 
    (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results[0]);
    });
});

// ==========================================
// PHONE NUMBERS ROUTES
// ==========================================
app.get('/api/farmers/:id/phones', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM Farmer_PhoneNumbers WHERE Farmer_ID=?';
    db.query(sql, [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

app.post('/api/farmers/:id/phones', authenticateToken, authorizeRole('Admin', 'Manager', 'Officer'), (req, res) => {
    const { Phone_Number, Phone_Type, Is_Primary } = req.body;
    const sql = 'INSERT INTO Farmer_PhoneNumbers(Farmer_ID, Phone_Number, Phone_Type, Is_Primary) VALUES(?, ?, ?, ?)';
    db.query(sql, [req.params.id, Phone_Number, Phone_Type || 'Mobile', Is_Primary || false], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ message: 'Phone number added successfully' });
    });
});

app.delete('/api/farmers/:id/phones/:phoneId', authenticateToken, authorizeRole('Admin', 'Manager', 'Officer'), (req, res) => {
    const sql = 'DELETE FROM Farmer_PhoneNumbers WHERE Phone_ID=? AND Farmer_ID=?';
    db.query(sql, [req.params.phoneId, req.params.id], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Phone number not found' });
        res.json({ message: 'Phone number deleted successfully' });
    });
});

// ==========================================
// BANK ROUTES (Enhanced)
// ==========================================
app.get('/api/farmers/:id/banks', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM Bank_Details WHERE Farmer_ID=?';
    db.query(sql, [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

app.post('/api/banks', authenticateToken, authorizeRole('Admin', 'Manager', 'Officer'), (req, res) => {
    const { Farmer_ID, First_Name, Last_Name, Bank_Name, Account_Type, Branch, IFSC, Account_Number, Is_Primary } = req.body;
    
    // Validate bank account first
    db.query('CALL validate_bank_account(?, ?, @is_valid, @message)', [IFSC, Account_Number], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        
        db.query('SELECT @is_valid as is_valid, @message as message', (err, results) => {
            if (err) return res.status(500).json({ error: err.message });
            
            if (!results[0].is_valid) {
                return res.status(400).json({ error: results[0].message });
            }
            
            const sql = `INSERT INTO Bank_Details(Farmer_ID, First_Name, Last_Name, Bank_Name, Account_Type, Branch, IFSC, Account_Number, Is_Primary) 
                         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)`;
            
            db.query(sql, [Farmer_ID, First_Name, Last_Name, Bank_Name, Account_Type, Branch, IFSC, Account_Number, Is_Primary || false], 
            (err, result) => {
                if (err) return res.status(500).json({ error: err.message });
                res.status(201).json({ message: 'Bank account added successfully', id: result.insertId });
            });
        });
    });
});

// Process transaction
app.post('/api/banks/:bankId/transactions', authenticateToken, authorizeRole('Admin', 'Manager'), (req, res) => {
    const { type, amount, description } = req.body;
    
    const sql = 'CALL process_transaction(?, ?, ?, ?, @success, @message, @transaction_id)';
    db.query(sql, [req.params.bankId, type, amount, description], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        
        db.query('SELECT @success as success, @message as message, @transaction_id as transaction_id', (err, results) => {
            if (err) return res.status(500).json({ error: err.message });
            
            const result = results[0];
            if (!result.success) {
                return res.status(400).json({ error: result.message });
            }
            
            res.json({
                success: true,
                message: result.message,
                transactionId: result.transaction_id
            });
        });
    });
});

// Get transaction history
app.get('/api/banks/:bankId/transactions', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM Transaction_Logs WHERE Bank_ID=? ORDER BY created_at DESC LIMIT 100';
    db.query(sql, [req.params.bankId], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// ==========================================
// CROP ROUTES (Enhanced)
// ==========================================
app.get('/api/farmers/:id/crops', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM Crop_Details WHERE Farmer_ID=? ORDER BY Season_Year DESC, Harvest_Start DESC';
    db.query(sql, [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

app.post('/api/crops', authenticateToken, authorizeRole('Admin', 'Manager', 'Officer'), (req, res) => {
    const { Crop_Name, Farmer_ID, Harvest_Start, Harvest_End, Fertilizers_Used, Type, Area_Planted, Expected_Yield, Season_Year } = req.body;
    
    const sql = `INSERT INTO Crop_Details(Crop_Name, Farmer_ID, Harvest_Start, Harvest_End, Fertilizers_Used, Type, Area_Planted, Expected_Yield, Season_Year) 
                 VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    
    db.query(sql, [Crop_Name, Farmer_ID, Harvest_Start, Harvest_End, Fertilizers_Used, Type, Area_Planted, Expected_Yield, Season_Year || new Date().getFullYear()], 
    (err, result) => {
        if (err) {
            if (err.sqlState === '45000') {
                return res.status(400).json({ error: err.message });
            }
            return res.status(500).json({ error: err.message });
        }
        res.status(201).json({ message: 'Crop added successfully', id: result.insertId });
    });
});

// Update crop status
app.patch('/api/crops/:id/status', authenticateToken, authorizeRole('Admin', 'Manager', 'Officer'), (req, res) => {
    const { status, actual_yield } = req.body;
    
    const sql = 'UPDATE Crop_Details SET Status=?, Actual_Yield=? WHERE Crop_ID=?';
    db.query(sql, [status, actual_yield || null, req.params.id], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Crop not found' });
        res.json({ message: 'Crop status updated successfully' });
    });
});

// Get crop yield report
app.get('/api/reports/crop-yield', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM vw_crop_yield_report ORDER BY Season_Year DESC, Crop_Type';
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Get upcoming harvests
app.get('/api/reports/upcoming-harvests', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM vw_upcoming_harvests';
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// ==========================================
// GOVERNMENT POLICIES ROUTES (Enhanced)
// ==========================================
app.get('/api/farmers/:id/policies', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM Gov_Policies WHERE Farmer_ID=? ORDER BY Application_Date DESC';
    db.query(sql, [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Check eligibility
app.post('/api/policies/check-eligibility', authenticateToken, (req, res) => {
    const { farmer_id, scheme_name } = req.body;
    
    db.query('CALL check_policy_eligibility(?, ?, @eligible, @reason)', [farmer_id, scheme_name], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        
        db.query('SELECT @eligible as eligible, @reason as reason', (err, results) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(results[0]);
        });
    });
});

app.post('/api/policies', authenticateToken, authorizeRole('Admin', 'Manager', 'Officer'), (req, res) => {
    const { Farmer_ID, Scheme_Name, Amount_Granted, Eligibility, Aadhar_Number, PAN_Number, Ration_Card, Expiry_Date } = req.body;
    
    const sql = `INSERT INTO Gov_Policies(Farmer_ID, Scheme_Name, Amount_Granted, Eligibility, Aadhar_Number, PAN_Number, Ration_Card, Expiry_Date) 
                 VALUES(?, ?, ?, ?, ?, ?, ?, ?)`;
    
    db.query(sql, [Farmer_ID, Scheme_Name, Amount_Granted, Eligibility, Aadhar_Number, PAN_Number, Ration_Card, Expiry_Date], 
    (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ message: 'Policy application submitted successfully', id: result.insertId });
    });
});

// Approve/Reject policy
app.patch('/api/policies/:id/status', authenticateToken, authorizeRole('Admin', 'Manager'), (req, res) => {
    const { status, disbursement_status } = req.body;
    
    const sql = 'UPDATE Gov_Policies SET Status=?, Approval_Date=?, Disbursement_Status=? WHERE Gov_ID=?';
    const approvalDate = status === 'Approved' ? new Date() : null;
    
    db.query(sql, [status, approvalDate, disbursement_status || 'Not Disbursed', req.params.id], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Policy not found' });
        res.json({ message: 'Policy status updated successfully' });
    });
});

// Get policy distribution report
app.get('/api/reports/policy-distribution', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM vw_policy_distribution';
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// ==========================================
// TAX ROUTES (Enhanced)
// ==========================================
app.get('/api/farmers/:id/taxes', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM Tax_Details WHERE Farmer_ID=? ORDER BY Due_Date DESC';
    db.query(sql, [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

app.post('/api/taxes', authenticateToken, authorizeRole('Admin', 'Manager'), (req, res) => {
    const { Farmer_ID, Tax_Type, Tax_Period, Tax_Amount, Due_Date } = req.body;
    
    const sql = `INSERT INTO Tax_Details(Farmer_ID, Current_Status, Tax_Type, Tax_Period, Tax_Amount, Due_Date) 
                 VALUES(?, 'Unpaid', ?, ?, ?, ?)`;
    
    db.query(sql, [Farmer_ID, Tax_Type, Tax_Period, Tax_Amount, Due_Date], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ message: 'Tax record added successfully', id: result.insertId });
    });
});

// Pay tax
app.post('/api/taxes/:id/pay', authenticateToken, (req, res) => {
    const { bank_id } = req.body;
    
    // Get tax details
    db.query('SELECT Tax_Amount, Penalty_Amount, Farmer_ID FROM Tax_Details WHERE Tax_ID=?', [req.params.id], (err, taxResults) => {
        if (err) return res.status(500).json({ error: err.message });
        if (taxResults.length === 0) return res.status(404).json({ error: 'Tax record not found' });
        
        const totalAmount = parseFloat(taxResults[0].Tax_Amount) + parseFloat(taxResults[0].Penalty_Amount);
        
        // Process payment through bank
        db.query('CALL process_transaction(?, "Tax_Payment", ?, ?, @success, @message, @transaction_id)', 
        [bank_id, totalAmount, `Tax payment for Tax ID: ${req.params.id}`], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            
            db.query('SELECT @success as success, @message as message', (err, results) => {
                if (err) return res.status(500).json({ error: err.message });
                
                if (!results[0].success) {
                    return res.status(400).json({ error: results[0].message });
                }
                
                // Update tax status
                db.query('UPDATE Tax_Details SET Current_Status="Paid", Payment_Date=NOW() WHERE Tax_ID=?', 
                [req.params.id], (err) => {
                    if (err) return res.status(500).json({ error: err.message });
                    res.json({ message: 'Tax paid successfully' });
                });
            });
        });
    });
});

// Get tax summary
app.get('/api/reports/tax-summary', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM vw_tax_summary ORDER BY Overdue_Amount DESC';
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Get top defaulters
app.get('/api/reports/top-defaulters', authenticateToken, authorizeRole('Admin', 'Manager'), (req, res) => {
    const sql = 'SELECT * FROM vw_top_defaulters LIMIT 10';
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// ==========================================
// DOCUMENT MANAGEMENT
// ==========================================
app.get('/api/farmers/:id/documents', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM Farmer_Documents WHERE Farmer_ID=? ORDER BY Uploaded_At DESC';
    db.query(sql, [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

app.post('/api/farmers/:id/documents', authenticateToken, upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }
    
    const { document_type } = req.body;
    const sql = `INSERT INTO Farmer_Documents(Farmer_ID, Document_Type, File_Name, File_Path, File_Size, Mime_Type) 
                 VALUES(?, ?, ?, ?, ?, ?)`;
    
    db.query(sql, [
        req.params.id,
        document_type,
        req.file.originalname,
        `/uploads/documents/${req.file.filename}`,
        req.file.size,
        req.file.mimetype
    ], (err, result) => {
        if (err) {
            fs.unlinkSync(req.file.path); // Delete uploaded file on error
            return res.status(500).json({ error: err.message });
        }
        res.status(201).json({ 
            message: 'Document uploaded successfully', 
            id: result.insertId,
            path: `/uploads/documents/${req.file.filename}`
        });
    });
});

// Verify document
app.patch('/api/documents/:id/verify', authenticateToken, authorizeRole('Admin', 'Manager'), (req, res) => {
    const sql = 'UPDATE Farmer_Documents SET Is_Verified=TRUE, Verified_By=?, Verified_At=NOW() WHERE Doc_ID=?';
    db.query(sql, [req.user.userId, req.params.id], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Document not found' });
        res.json({ message: 'Document verified successfully' });
    });
});

// ==========================================
// NOTIFICATIONS
// ==========================================
app.get('/api/notifications', authenticateToken, (req, res) => {
    const { farmer_id, is_read } = req.query;
    
    let sql = 'SELECT * FROM Notifications WHERE 1=1';
    const params = [];
    
    if (farmer_id) {
        sql += ' AND Farmer_ID=?';
        params.push(farmer_id);
    }
    if (is_read !== undefined) {
        sql += ' AND Is_Read=?';
        params.push(is_read === 'true');
    }
    
    sql += ' ORDER BY Priority DESC, created_at DESC LIMIT 50';
    
    db.query(sql, params, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Mark notification as read
app.patch('/api/notifications/:id/read', authenticateToken, (req, res) => {
    const sql = 'UPDATE Notifications SET Is_Read=TRUE, read_at=NOW() WHERE Notification_ID=?';
    db.query(sql, [req.params.id], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Notification not found' });
        res.json({ message: 'Notification marked as read' });
    });
});

// Mark all as read
app.patch('/api/notifications/read-all', authenticateToken, (req, res) => {
    const { farmer_id } = req.body;
    const sql = 'UPDATE Notifications SET Is_Read=TRUE, read_at=NOW() WHERE Farmer_ID=? AND Is_Read=FALSE';
    db.query(sql, [farmer_id], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: `${result.affectedRows} notifications marked as read` });
    });
});

// Get unread count
app.get('/api/notifications/unread-count', authenticateToken, (req, res) => {
    const { farmer_id } = req.query;
    const sql = 'SELECT COUNT(*) as count FROM Notifications WHERE Farmer_ID=? AND Is_Read=FALSE';
    db.query(sql, [farmer_id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ count: results[0].count });
    });
});

// ==========================================
// DASHBOARD & STATISTICS
// ==========================================
app.get('/api/dashboard/stats', authenticateToken, (req, res) => {
    db.query('CALL get_dashboard_stats()', (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        
        res.json({
            overview: results[0][0],
            byState: results[1],
            crops: results[2],
            taxes: results[3][0],
            policies: results[4]
        });
    });
});

// State-wise statistics
app.get('/api/reports/state-statistics', authenticateToken, (req, res) => {
    const sql = `
        SELECT 
            State, 
            COUNT(*) AS Total_Farmers,
            AVG(Land_Size) AS Avg_Land_Size,
            SUM(Land_Size) AS Total_Land,
            COUNT(DISTINCT CASE WHEN Status='Active' THEN Farmer_ID END) as Active_Farmers
        FROM Farmer_Details
        GROUP BY State
        ORDER BY Total_Farmers DESC
    `;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Bank statistics
app.get('/api/reports/bank-statistics', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM vw_bank_statistics ORDER BY Total_Farmers DESC';
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Financial overview
app.get('/api/reports/financial-overview', authenticateToken, authorizeRole('Admin', 'Manager'), (req, res) => {
    const sql = `
        SELECT 
            (SELECT SUM(Account_Balance) FROM Bank_Details) as Total_Bank_Balance,
            (SELECT SUM(Amount_Granted) FROM Gov_Policies WHERE Status='Approved') as Total_Policy_Amount,
            (SELECT SUM(Tax_Amount) FROM Tax_Details WHERE Current_Status='Paid') as Total_Tax_Collected,
            (SELECT SUM(Tax_Amount) FROM Tax_Details WHERE Current_Status='Unpaid') as Total_Tax_Pending,
            (SELECT SUM(Tax_Amount + Penalty_Amount) FROM Tax_Details WHERE Current_Status='Overdue') as Total_Overdue
    `;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results[0]);
    });
});

// Complex reports - Farmers above average land size in their state
app.get('/api/reports/above-average-farmers', authenticateToken, (req, res) => {
    const sql = `
        SELECT f.Farmer_ID, f.First_Name, f.Last_Name, f.State, f.Land_Size,
               (SELECT AVG(Land_Size) FROM Farmer_Details WHERE State = f.State) as State_Avg_Land
        FROM Farmer_Details f
        WHERE f.Land_Size > (
            SELECT AVG(Land_Size) 
            FROM Farmer_Details 
            WHERE State = f.State
        )
        ORDER BY f.State, f.Land_Size DESC
    `;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Farmers with multiple crops but no bank account
app.get('/api/reports/crops-no-bank', authenticateToken, (req, res) => {
    const sql = `
        SELECT f.Farmer_ID, 
               CONCAT(f.First_Name, ' ', f.Last_Name) as Farmer_Name,
               f.Email_ID, f.City, f.State,
               COUNT(c.Crop_ID) as Total_Crops
        FROM Farmer_Details f
        JOIN Crop_Details c ON f.Farmer_ID = c.Farmer_ID
        LEFT JOIN Bank_Details b ON f.Farmer_ID = b.Farmer_ID
        WHERE b.Bank_ID IS NULL
        GROUP BY f.Farmer_ID
        HAVING Total_Crops > 1
        ORDER BY Total_Crops DESC
    `;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Tax vs Subsidy comparison
app.get('/api/reports/tax-vs-subsidy', authenticateToken, (req, res) => {
    const sql = `
        SELECT 
            f.Farmer_ID,
            CONCAT(f.First_Name, ' ', f.Last_Name) as Farmer_Name,
            f.State,
            COALESCE(SUM(t.Tax_Amount), 0) as Total_Tax,
            COALESCE(SUM(CASE WHEN g.Status='Approved' THEN g.Amount_Granted ELSE 0 END), 0) as Total_Subsidy,
            COALESCE(SUM(CASE WHEN g.Status='Approved' THEN g.Amount_Granted ELSE 0 END), 0) - 
            COALESCE(SUM(t.Tax_Amount), 0) as Net_Benefit
        FROM Farmer_Details f
        LEFT JOIN Tax_Details t ON f.Farmer_ID = t.Farmer_ID
        LEFT JOIN Gov_Policies g ON f.Farmer_ID = g.Farmer_ID
        GROUP BY f.Farmer_ID
        ORDER BY Net_Benefit DESC
        LIMIT 50
    `;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// ==========================================
// SAVED FILTERS
// ==========================================
app.get('/api/saved-filters', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM Saved_Filters WHERE User_ID=? ORDER BY Is_Default DESC, created_at DESC';
    db.query(sql, [req.user.userId], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

app.post('/api/saved-filters', authenticateToken, (req, res) => {
    const { filter_name, filter_criteria, is_default } = req.body;
    
    // If setting as default, unset other defaults
    if (is_default) {
        db.query('UPDATE Saved_Filters SET Is_Default=FALSE WHERE User_ID=?', [req.user.userId]);
    }
    
    const sql = 'INSERT INTO Saved_Filters(User_ID, Filter_Name, Filter_Criteria, Is_Default) VALUES(?, ?, ?, ?)';
    db.query(sql, [req.user.userId, filter_name, JSON.stringify(filter_criteria), is_default || false], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ message: 'Filter saved successfully', id: result.insertId });
    });
});

app.delete('/api/saved-filters/:id', authenticateToken, (req, res) => {
    const sql = 'DELETE FROM Saved_Filters WHERE Filter_ID=? AND User_ID=?';
    db.query(sql, [req.params.id, req.user.userId], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Filter not found' });
        res.json({ message: 'Filter deleted successfully' });
    });
});

// ==========================================
// AUDIT LOGS
// ==========================================
app.get('/api/audit-logs', authenticateToken, authorizeRole('Admin', 'Manager'), (req, res) => {
    const { table_name, operation, start_date, end_date, limit = 100 } = req.query;
    
    let sql = 'SELECT * FROM Audit_Logs WHERE 1=1';
    const params = [];
    
    if (table_name) {
        sql += ' AND Table_Name=?';
        params.push(table_name);
    }
    if (operation) {
        sql += ' AND Operation=?';
        params.push(operation);
    }
    if (start_date) {
        sql += ' AND created_at >= ?';
        params.push(start_date);
    }
    if (end_date) {
        sql += ' AND created_at <= ?';
        params.push(end_date);
    }
    
    sql += ' ORDER BY created_at DESC LIMIT ?';
    params.push(parseInt(limit));
    
    db.query(sql, params, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// ==========================================
// EXPORT ROUTES
// ==========================================
app.get('/api/export/farmers', authenticateToken, (req, res) => {
    const { format = 'json', ...filters } = req.query;
    
    let sql = 'SELECT * FROM Farmer_Details WHERE 1=1';
    const params = [];
    
    if (filters.state) {
        sql += ' AND State=?';
        params.push(filters.state);
    }
    if (filters.status) {
        sql += ' AND Status=?';
        params.push(filters.status);
    }
    
    db.query(sql, params, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        
        if (format === 'csv') {
            // Convert to CSV
            const headers = Object.keys(results[0] || {});
            const csv = [
                headers.join(','),
                ...results.map(row => headers.map(h => JSON.stringify(row[h] || '')).join(','))
            ].join('\n');
            
            res.setHeader('Content-Type', 'text/csv');
            res.setHeader('Content-Disposition', 'attachment; filename=farmers.csv');
            res.send(csv);
        } else {
            res.json(results);
        }
    });
});

app.get('/api/export/tax-report', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM vw_tax_summary';
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

app.get('/api/export/crop-report', authenticateToken, (req, res) => {
    const sql = 'SELECT * FROM vw_crop_yield_report';
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// ==========================================
// ANALYTICS ENDPOINTS
// ==========================================

// Farmer growth trend
app.get('/api/analytics/farmer-growth', authenticateToken, (req, res) => {
    const sql = `
        SELECT 
            DATE_FORMAT(Registration_Date, '%Y-%m') as Month,
            COUNT(*) as New_Farmers,
            SUM(COUNT(*)) OVER (ORDER BY DATE_FORMAT(Registration_Date, '%Y-%m')) as Cumulative_Farmers
        FROM Farmer_Details
        WHERE Registration_Date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
        GROUP BY DATE_FORMAT(Registration_Date, '%Y-%m')
        ORDER BY Month
    `;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Crop type distribution
app.get('/api/analytics/crop-distribution', authenticateToken, (req, res) => {
    const sql = `
        SELECT 
            Type,
            COUNT(*) as Count,
            SUM(Area_Planted) as Total_Area,
            AVG(Actual_Yield) as Avg_Yield
        FROM Crop_Details
        WHERE Season_Year = YEAR(CURDATE())
        GROUP BY Type
    `;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Monthly tax collection
app.get('/api/analytics/tax-collection', authenticateToken, (req, res) => {
    const sql = `
        SELECT 
            DATE_FORMAT(Payment_Date, '%Y-%m') as Month,
            COUNT(*) as Payments_Count,
            SUM(Tax_Amount) as Total_Collected
        FROM Tax_Details
        WHERE Current_Status = 'Paid'
        AND Payment_Date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
        GROUP BY DATE_FORMAT(Payment_Date, '%Y-%m')
        ORDER BY Month
    `;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Policy approval rate
app.get('/api/analytics/policy-approval-rate', authenticateToken, (req, res) => {
    const sql = `
        SELECT 
            Scheme_Name,
            COUNT(*) as Total_Applications,
            SUM(CASE WHEN Status='Approved' THEN 1 ELSE 0 END) as Approved,
            SUM(CASE WHEN Status='Rejected' THEN 1 ELSE 0 END) as Rejected,
            SUM(CASE WHEN Status='Pending' THEN 1 ELSE 0 END) as Pending,
            ROUND(SUM(CASE WHEN Status='Approved' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 2) as Approval_Rate
        FROM Gov_Policies
        GROUP BY Scheme_Name
        ORDER BY Total_Applications DESC
    `;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Land distribution by state
app.get('/api/analytics/land-distribution', authenticateToken, (req, res) => {
    const sql = `
        SELECT 
            State,
            COUNT(*) as Farmer_Count,
            SUM(Land_Size) as Total_Land,
            AVG(Land_Size) as Avg_Land,
            MIN(Land_Size) as Min_Land,
            MAX(Land_Size) as Max_Land
        FROM Farmer_Details
        WHERE Status = 'Active'
        GROUP BY State
        ORDER BY Total_Land DESC
    `;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// ==========================================
// UTILITY ROUTES
// ==========================================

// Get distinct values for filters
app.get('/api/utils/states', authenticateToken, (req, res) => {
    const sql = 'SELECT DISTINCT State FROM Farmer_Details ORDER BY State';
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results.map(r => r.State));
    });
});

app.get('/api/utils/cities', authenticateToken, (req, res) => {
    const { state } = req.query;
    let sql = 'SELECT DISTINCT City FROM Farmer_Details';
    const params = [];
    
    if (state) {
        sql += ' WHERE State=?';
        params.push(state);
    }
    
    sql += ' ORDER BY City';
    
    db.query(sql, params, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results.map(r => r.City));
    });
});

app.get('/api/utils/crop-types', authenticateToken, (req, res) => {
    res.json(['Rabi', 'Kharif', 'Zaid']);
});

app.get('/api/utils/banks', authenticateToken, (req, res) => {
    const sql = 'SELECT DISTINCT Bank_Name FROM Bank_Details ORDER BY Bank_Name';
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results.map(r => r.Bank_Name));
    });
});

app.get('/api/utils/schemes', authenticateToken, (req, res) => {
    const sql = 'SELECT DISTINCT Scheme_Name FROM Gov_Policies ORDER BY Scheme_Name';
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results.map(r => r.Scheme_Name));
    });
});

// ==========================================
// HEALTH CHECK
// ==========================================
app.get('/api/health', (req, res) => {
    db.query('SELECT 1', (err) => {
        if (err) {
            return res.status(503).json({ status: 'unhealthy', database: 'disconnected' });
        }
        res.json({ status: 'healthy', database: 'connected', timestamp: new Date() });
    });
});

// Root route
app.get('/', (req, res) => {
    res.json({ 
        message: "Farmer Bank Management API v2.0",
        version: "2.0.0",
        documentation: "/api/docs",
        endpoints: {
            auth: "/api/auth/*",
            farmers: "/api/farmers/*",
            banks: "/api/banks/*",
            crops: "/api/crops/*",
            policies: "/api/policies/*",
            taxes: "/api/taxes/*",
            documents: "/api/farmers/:id/documents",
            notifications: "/api/notifications/*",
            dashboard: "/api/dashboard/*",
            reports: "/api/reports/*",
            analytics: "/api/analytics/*",
            export: "/api/export/*",
            utils: "/api/utils/*"
        }
    });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ 
        error: 'Something went wrong!', 
        message: err.message,
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ error: 'Route not found' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`📊 Dashboard stats: http://localhost:${PORT}/api/dashboard/stats`);
    console.log(`🔐 Authentication required for most endpoints`);
});