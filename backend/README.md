# Farmer Bank Management System - Backend

A comprehensive full-stack application for managing farmer information, banking, crops, government policies, and taxes with advanced DBMS concepts.

## 🎯 Features Implemented

### Core DBMS Concepts
- ✅ **DDL**: CREATE, ALTER, DROP tables with proper constraints
- ✅ **DML**: INSERT, UPDATE, DELETE, SELECT operations
- ✅ **Constraints**: PRIMARY KEY, FOREIGN KEY, UNIQUE, CHECK, DEFAULT
- ✅ **Stored Procedures**: Complex business logic encapsulation
- ✅ **Functions**: Reusable calculations (credit score, totals)
- ✅ **Triggers**: Auto-audit, validation, notifications
- ✅ **Views**: Pre-computed reports and summaries
- ✅ **Events**: Scheduled tasks (overdue taxes, notifications)
- ✅ **Transactions**: ACID compliance with ROLLBACK
- ✅ **Joins**: INNER, LEFT, nested, correlated queries
- ✅ **Aggregates**: COUNT, SUM, AVG, GROUP BY, HAVING
- ✅ **Subqueries**: Nested and correlated subqueries
- ✅ **Indexes**: Performance optimization

### Application Features
1. **Authentication & Authorization**
   - JWT-based authentication
   - Role-based access control (Admin, Manager, Officer, Viewer)
   - User management

2. **Farmer Management**
   - CRUD operations for farmers
   - Advanced search and filtering
   - Credit score calculation
   - Complete profile views

3. **Banking System**
   - Multiple bank accounts per farmer
   - Transaction processing with ACID properties
   - Balance management
   - Transaction history
   - Primary account designation

4. **Crop Management**
   - Crop tracking (Rabi, Kharif, Zaid)
   - Harvest scheduling
   - Yield tracking
   - Duplicate prevention
   - Upcoming harvest notifications

5. **Government Policies**
   - Policy application management
   - Eligibility checking
   - Auto-approval for small amounts
   - Disbursement tracking
   - Expiry notifications

6. **Tax Management**
   - Tax record management
   - Payment processing
   - Automatic overdue marking
   - Penalty calculation
   - Payment history

7. **Document Management**
   - File upload (Aadhar, PAN, photos, etc.)
   - Document verification
   - Secure storage

8. **Notifications**
   - Real-time notifications
   - Priority-based system
   - Read/Unread tracking
   - Multiple categories

9. **Reporting & Analytics**
   - Dashboard statistics
   - Financial overview
   - State-wise reports
   - Crop yield reports
   - Tax summaries
   - Top defaulters
   - Growth trends

10. **Data Export**
    - CSV/JSON export
    - Custom report generation
    - Filtered exports

11. **Audit Logging**
    - Complete audit trail
    - User action tracking
    - Change history

## 📋 Prerequisites

- Node.js (v16 or higher)
- MySQL (v8.0 or higher)
- npm or yarn

## 🚀 Installation

### 1. Clone the Repository
```bash
git clone <repository-url>
cd farmer-bank-backend
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment
```bash
cp .env.example .env
# Edit .env with your database credentials
```

### 4. Setup Database

#### Option A: Manual Setup
```bash
# Login to MySQL
mysql -u root -p

# Create database
CREATE DATABASE farmer_bank_db;
USE farmer_bank_db;

# Run the schema file
source backend/schema.sql

# Run stored procedures
source backend/procedures.sql

# Run triggers and views
source backend/triggers_views.sql
```

#### Option B: Automated Setup (if script provided)
```bash
npm run db:setup
npm run db:seed
```

### 5. Start the Server
```bash
# Development mode
npm run dev

# Production mode
npm start
```

Server will start at `http://localhost:5000`

## 📁 Project Structure

```
backend/
├── server.js              # Main server file
├── db.js                  # Database connection
├── package.json           # Dependencies
├── .env                   # Environment variables
├── .env.example          # Environment template
├── schema.sql            # Database schema
├── procedures.sql        # Stored procedures & functions
├── triggers_views.sql    # Triggers, views & events
├── uploads/              # File uploads directory
│   └── documents/
└── README.md            # This file
```

## 🔐 API Endpoints

### Authentication
```
POST   /api/auth/register      - Register new user
POST   /api/auth/login         - Login user
GET    /api/auth/me            - Get current user
```

### Farmers
```
GET    /api/farmers                    - Get all farmers (with filters)
POST   /api/farmers                    - Create farmer
GET    /api/farmers/:id                - Get farmer by ID
PUT    /api/farmers/:id                - Update farmer
DELETE /api/farmers/:id                - Delete farmer
GET    /api/farmers/:id/credit-score   - Get credit score
POST   /api/farmers/search/advanced    - Advanced search
```

### Phone Numbers
```
GET    /api/farmers/:id/phones         - Get phone numbers
POST   /api/farmers/:id/phones         - Add phone number
DELETE /api/farmers/:id/phones/:phoneId - Delete phone
```

### Banking
```
GET    /api/farmers/:id/banks          - Get bank accounts
POST   /api/banks                      - Create bank account
POST   /api/banks/:bankId/transactions - Process transaction
GET    /api/banks/:bankId/transactions - Get transaction history
```

### Crops
```
GET    /api/farmers/:id/crops          - Get crops
POST   /api/crops                      - Add crop
PATCH  /api/crops/:id/status           - Update crop status
GET    /api/reports/crop-yield         - Crop yield report
GET    /api/reports/upcoming-harvests  - Upcoming harvests
```

### Government Policies
```
GET    /api/farmers/:id/policies       - Get policies
POST   /api/policies                   - Apply for policy
POST   /api/policies/check-eligibility - Check eligibility
PATCH  /api/policies/:id/status        - Update policy status
GET    /api/reports/policy-distribution - Policy distribution
```

### Taxes
```
GET    /api/farmers/:id/taxes          - Get tax records
POST   /api/taxes                      - Create tax record
POST   /api/taxes/:id/pay              - Pay tax
GET    /api/reports/tax-summary        - Tax summary
GET    /api/reports/top-defaulters     - Top defaulters
```

### Documents
```
GET    /api/farmers/:id/documents      - Get documents
POST   /api/farmers/:id/documents      - Upload document
PATCH  /api/documents/:id/verify       - Verify document
```

### Notifications
```
GET    /api/notifications              - Get notifications
PATCH  /api/notifications/:id/read     - Mark as read
PATCH  /api/notifications/read-all     - Mark all as read
GET    /api/notifications/unread-count - Get unread count
```

### Dashboard & Reports
```
GET    /api/dashboard/stats                - Dashboard statistics
GET    /api/reports/state-statistics       - State-wise stats
GET    /api/reports/bank-statistics        - Bank statistics
GET    /api/reports/financial-overview     - Financial overview
GET    /api/reports/above-average-farmers  - Above avg farmers
GET    /api/reports/crops-no-bank          - Crops without bank
GET    /api/reports/tax-vs-subsidy         - Tax vs subsidy
```

### Analytics
```
GET    /api/analytics/farmer-growth        - Farmer growth trend
GET    /api/analytics/crop-distribution    - Crop distribution
GET    /api/analytics/tax-collection       - Tax collection trend
GET    /api/analytics/policy-approval-rate - Policy approval rates
GET    /api/analytics/land-distribution    - Land distribution
```

### Export
```
GET    /api/export/farmers                 - Export farmers (CSV/JSON)
GET    /api/export/tax-report              - Export tax report
GET    /api/export/crop-report             - Export crop report
```

### Utilities
```
GET    /api/utils/states                   - Get all states
GET    /api/utils/cities                   - Get cities (by state)
GET    /api/utils/crop-types               - Get crop types
GET    /api/utils/banks                    - Get bank names
GET    /api/utils/schemes                  - Get scheme names
```

### Health Check
```
GET    /api/health                         - API health status
```

## 🔒 Authentication

Most endpoints require authentication. Include the JWT token in the Authorization header:

```
Authorization: Bearer <your-jwt-token>
```

### User Roles & Permissions
- **Admin**: Full access to all operations
- **Manager**: Read/write access, cannot delete critical data
- **Officer**: Can create and update records
- **Viewer**: Read-only access

## 📊 Database Schema

### Core Tables
1. **Farmer_Details** - Farmer personal information
2. **Farmer_PhoneNumbers** - Multiple phone numbers
3. **Bank_Details** - Banking information
4. **Crop_Details** - Crop cultivation records
5. **Gov_Policies** - Government policy applications
6. **Tax_Details** - Tax records and payments
7. **Users** - System users for authentication
8. **Farmer_Documents** - Document management
9. **Notifications** - System notifications
10. **Audit_Logs** - Complete audit trail
11. **Transaction_Logs** - Banking transactions
12. **Saved_Filters** - User search preferences

### Key Stored Procedures
- `validate_bank_account()` - Validate IFSC and account
- `check_policy_eligibility()` - Check farmer eligibility
- `calculate_tax_penalty()` - Calculate overdue penalties
- `process_transaction()` - Handle bank transactions
- `search_farmers()` - Advanced farmer search
- `get_dashboard_stats()` - Compute dashboard data

### Key Functions
- `calculate_credit_score()` - Compute farmer credit score
- `get_total_policy_amount()` - Get total approved subsidies

### Key Views
- `vw_active_farmers` - Active farmer summary
- `vw_tax_summary` - Tax summary per farmer
- `vw_crop_yield_report` - Crop yield statistics
- `vw_eligible_farmers` - Eligible for policies
- `vw_bank_statistics` - Bank-wise statistics
- `vw_upcoming_harvests` - Upcoming harvest schedule
- `vw_top_defaulters` - Top tax defaulters
- `vw_policy_distribution` - Policy distribution

### Automated Events
- Daily: Mark overdue taxes
- Daily: Calculate penalties
- Daily: Notify upcoming harvests (7 days)
- Weekly: Notify expiring policies (30 days)

## 🧪 Testing

### Manual API Testing
Use Postman or similar tools:

1. Register a user:
```json
POST /api/auth/register
{
  "username": "admin",
  "email": "admin@example.com",
  "password": "password123",
  "role": "Admin"
}
```

2. Login:
```json
POST /api/auth/login
{
  "username": "admin",
  "password": "password123"
}
```

3. Use the returned token for subsequent requests.

## 🔧 Configuration

### Database Optimization
```sql
-- Enable query cache
SET GLOBAL query_cache_size = 1048576;

-- Optimize table
OPTIMIZE TABLE Farmer_Details;

-- Analyze tables
ANALYZE TABLE Crop_Details, Tax_Details;
```

### Event Scheduler
```sql
-- Enable event scheduler
SET GLOBAL event_scheduler = ON;

-- Check events
SHOW EVENTS;
```

## 📈 Performance Tips

1. **Indexes**: Already created on frequently queried columns
2. **Connection Pooling**: Consider using connection pool for production
3. **Caching**: Implement Redis for frequently accessed data
4. **Pagination**: Always use limits for large result sets
5. **Async Operations**: Use async/await properly

## 🐛 Troubleshooting

### Common Issues

1. **Database Connection Error**
   - Check MySQL is running
   - Verify credentials in .env
   - Ensure database exists

2. **Port Already in Use**
   - Change PORT in .env
   - Kill process using port 5000

3. **File Upload Issues**
   - Check uploads directory permissions
   - Verify MAX_FILE_SIZE setting

4. **Trigger/Event Not Working**
   - Enable event scheduler
   - Check trigger syntax
   - Review error logs

## 📝 Development Notes

### Adding New Features
1. Update database schema
2. Create/update stored procedures if needed
3. Add API endpoints in server.js
4. Update this README

### Database Migrations
For schema changes:
1. Backup database
2. Create migration script
3. Test on development first
4. Document changes

## 🤝 Contributing

1. Fork the repository
2. Create feature branch
3. Commit changes
4. Push to branch
5. Create Pull Request

## 📄 License

MIT License - feel free to use this project for learning and development.

## 👥 Support

For issues and questions:
- Open an issue on GitHub
- Email: support@farmerbank.com

## 🎓 Learning Resources

This project demonstrates:
- RESTful API design
- JWT authentication
- RBAC implementation
- Complex SQL queries
- Stored procedures & triggers
- Transaction management
- File upload handling
- Audit logging
- Real-time notifications

Perfect for learning advanced DBMS concepts and Node.js backend development!