# PayrollPK - HR and Payroll System (SaaS)

This project is a complete, beginner-friendly HR and Payroll System. The public website and the app run in the browser.

## Pages
- Public site: index.html (Home), about.html, features.html, services.html, contact.html
- Sign up and login: signup.html, login.html
- Company app (HR, Manager, Employee): app/dashboard.html, employees, departments, attendance, leaves, salaries, reports, subscription
- Super admin: admin/index.html, tenants, payments, plans, contacts

## Demo login
- Super admin: admin@payrollpk.example / admin123
- Create a company from Sign up (the first user becomes the HR Officer).
- To try the other roles, add employees and create login accounts in the Users table (or extend the employees page with an account field).

## Key rules
- Each company (tenant) has its own data, and every query filters by tenant_id.
- Subscription is PKR 6,000 per month. Unpaid or expired tenants are redirected to the subscription page.
- Salary = days worked x daily rate - deductions.