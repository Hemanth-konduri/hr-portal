const { pool } = require('../config/database');
const { recalculatePayslipForUserMonth } = require('../utils/payroll');

const getLocalDateString = () => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const checkIn = async (req, res) => {
  try {
    const { latitude, longitude, location_name, client_time } = req.body;
    const userId = req.user.id;
    const date = getLocalDateString();

    const [existing] = await pool.query(
      'SELECT id FROM attendance WHERE user_id = ? AND date = ?',
      [userId, date]
    );
    if (existing.length) return res.status(400).json({ msg: 'Already checked in today' });

    // Use client's local time for late calculation, fallback to server time
    let checkInTime;
    if (client_time) {
      // Parse client time and extract HH:MM:SS
      const clientDate = new Date(client_time);
      checkInTime = clientDate.toLocaleTimeString('en-US', { hour12: false });
    } else {
      // Fallback to server time
      const now = new Date();
      checkInTime = now.toLocaleTimeString('en-US', { hour12: false });
    }

    // Rules:
    // Office start: 9:30 AM
    // > 9:30 AM => is_late = true
    // > 9:45 AM (more than 15 minutes after 9:30 AM) => status = 'half_day' (Half-Day LOP)
    // <= 9:45 AM => status = 'present'
    const isLate = checkInTime > '09:30:00';
    const isHalfDayLop = checkInTime > '09:45:00';
    const status = isHalfDayLop ? 'half_day' : 'present';

    await pool.query(
      `INSERT INTO attendance (user_id, date, check_in_time, check_in_lat, check_in_lng, status, is_late, notes)
       VALUES (?, ?, NOW(), ?, ?, ?, ?, ?)`,
      [userId, date, latitude, longitude, status, isLate, location_name || null]
    );

    if (isHalfDayLop) {
      await pool.query(
        'UPDATE leave_balance SET lop_count = lop_count + 0.5 WHERE user_id = ?',
        [userId]
      );
    }

    // Auto recalculate payroll for current month if payslip exists
    const [dY, dM] = date.split('-');
    await recalculatePayslipForUserMonth(userId, parseInt(dM, 10), parseInt(dY, 10));

    const [rows] = await pool.query(
      'SELECT * FROM attendance WHERE user_id = ? AND date = ?',
      [userId, date]
    );

    res.json({ msg: 'Check-in successful', isLate, isHalfDayLop, status, attendance: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error' });
  }
};

const checkOut = async (req, res) => {
  try {
    const { latitude, longitude } = req.body;
    const userId = req.user.id;
    const date = getLocalDateString();

    const [attendance] = await pool.query(
      'SELECT id, check_in_time, check_out_time FROM attendance WHERE user_id = ? AND date = ?',
      [userId, date]
    );
    if (!attendance.length) return res.status(400).json({ msg: 'Not checked in today' });
    if (attendance[0].check_out_time) return res.status(400).json({ msg: 'Already checked out today' });

    // Calculate overtime: if checkout > 18:30
    const now = new Date();
    const checkOutTime = now.toLocaleTimeString('en-US', { hour12: false });
    const overtimeHours = checkOutTime > '18:30:00'
      ? parseFloat(((now - new Date(attendance[0].check_in_time)) / 3600000 - 9).toFixed(2))
      : 0;

    await pool.query(
      `UPDATE attendance SET check_out_time = NOW(), check_out_lat = ?, check_out_lng = ?, overtime_hours = ? WHERE id = ?`,
      [latitude, longitude, Math.max(0, overtimeHours), attendance[0].id]
    );

    const [rows] = await pool.query('SELECT * FROM attendance WHERE id = ?', [attendance[0].id]);

    res.json({ msg: 'Check-out successful', overtimeHours: Math.max(0, overtimeHours), attendance: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error' });
  }
};

// Employee: own attendance with optional date range filter
const getEmployeeAttendance = async (req, res) => {
  try {
    const userId = req.user.id;
    const { from_date, to_date, status, month, year } = req.query;

    let query = 'SELECT * FROM attendance WHERE user_id = ?';
    const params = [userId];

    if (from_date) { query += ' AND date >= ?'; params.push(from_date); }
    if (to_date)   { query += ' AND date <= ?'; params.push(to_date); }
    if (status)    { query += ' AND status = ?'; params.push(status); }
    if (month)     { query += ' AND MONTH(date) = ?'; params.push(month); }
    if (year)      { query += ' AND YEAR(date) = ?'; params.push(year); }

    query += ' ORDER BY date DESC';

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ msg: 'Server error' });
  }
};

// Employee: monthly summary stats
const getMyAttendanceSummary = async (req, res) => {
  try {
    const userId = req.user.id;
    const month = req.query.month || new Date().getMonth() + 1;
    const year  = req.query.year  || new Date().getFullYear();

    const [rows] = await pool.query(
      `SELECT
        COUNT(*) AS total_days,
        SUM(CASE WHEN status = 'present'  THEN 1 ELSE 0 END) AS present,
        SUM(CASE WHEN status = 'absent'   THEN 1 ELSE 0 END) AS absent,
        SUM(CASE WHEN status = 'half_day' THEN 1 ELSE 0 END) AS half_day,
        SUM(CASE WHEN status = 'lop'      THEN 1 ELSE 0 END) AS lop,
        SUM(CASE WHEN is_late = 1         THEN 1 ELSE 0 END) AS late_count,
        COALESCE(SUM(overtime_hours), 0)                     AS total_overtime
       FROM attendance
       WHERE user_id = ? AND MONTH(date) = ? AND YEAR(date) = ?`,
      [userId, month, year]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ msg: 'Server error' });
  }
};

// Admin: all attendance with rich filters
const getAllAttendance = async (req, res) => {
  try {
    const { user_id, from_date, to_date, status, is_late, department, month, year, search } = req.query;

    let query = `
      SELECT a.*, u.full_name, u.employee_id, u.department_id,
             d.name AS department
      FROM attendance a
      JOIN users u ON a.user_id = u.id
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.role = 'employee'
    `;
    const params = [];

    if (user_id)    { query += ' AND a.user_id = ?';          params.push(user_id); }
    if (from_date)  { query += ' AND a.date >= ?';            params.push(from_date); }
    if (to_date)    { query += ' AND a.date <= ?';            params.push(to_date); }
    if (status)     { query += ' AND a.status = ?';           params.push(status); }
    if (is_late === 'true')  { query += ' AND a.is_late = 1'; }
    if (is_late === 'false') { query += ' AND a.is_late = 0'; }
    if (department) { query += ' AND d.name = ?';             params.push(department); }
    if (month)      { query += ' AND MONTH(a.date) = ?';      params.push(month); }
    if (year)       { query += ' AND YEAR(a.date) = ?';       params.push(year); }
    if (search)     {
      query += ' AND (u.full_name LIKE ? OR u.employee_id LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    query += ' ORDER BY a.date DESC, u.full_name ASC';

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error' });
  }
};

// Admin: summary stats for dashboard/reports
const getAttendanceSummary = async (req, res) => {
  try {
    const { month, year, department } = req.query;
    const m = month || new Date().getMonth() + 1;
    const y = year  || new Date().getFullYear();

    let query = `
      SELECT
        COUNT(DISTINCT a.user_id)                                    AS total_employees,
        SUM(CASE WHEN a.status = 'present'  THEN 1 ELSE 0 END)      AS present,
        SUM(CASE WHEN a.status = 'absent'   THEN 1 ELSE 0 END)      AS absent,
        SUM(CASE WHEN a.status = 'half_day' THEN 1 ELSE 0 END)      AS half_day,
        SUM(CASE WHEN a.status = 'lop'      THEN 1 ELSE 0 END)      AS lop,
        SUM(CASE WHEN a.is_late = 1         THEN 1 ELSE 0 END)      AS late_count,
        COALESCE(SUM(a.overtime_hours), 0)                          AS total_overtime,
        COUNT(*)                                                     AS total_records
      FROM attendance a
      JOIN users u ON a.user_id = u.id
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.role = 'employee'
        AND MONTH(a.date) = ? AND YEAR(a.date) = ?
    `;
    const params = [m, y];

    if (department) { query += ' AND d.name = ?'; params.push(department); }

    const [rows] = await pool.query(query, params);
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ msg: 'Server error' });
  }
};

// Admin: per-employee monthly summary (for report table)
const getEmployeeMonthlySummary = async (req, res) => {
  try {
    const { month, year, department } = req.query;
    const m = month || new Date().getMonth() + 1;
    const y = year  || new Date().getFullYear();

    let query = `
      SELECT
        u.id, u.full_name, u.employee_id, d.name AS department,
        SUM(CASE WHEN a.status = 'present'  THEN 1 ELSE 0 END) AS present,
        SUM(CASE WHEN a.status = 'absent'   THEN 1 ELSE 0 END) AS absent,
        SUM(CASE WHEN a.status = 'half_day' THEN 1 ELSE 0 END) AS half_day,
        SUM(CASE WHEN a.status = 'lop'      THEN 1 ELSE 0 END) AS lop,
        SUM(CASE WHEN a.is_late = 1         THEN 1 ELSE 0 END) AS late_count,
        ROUND(COALESCE(SUM(a.overtime_hours), 0), 2)           AS overtime_hours
      FROM users u
      LEFT JOIN attendance a ON u.id = a.user_id
        AND MONTH(a.date) = ? AND YEAR(a.date) = ?
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.role = 'employee' AND u.status = 'active'
    `;
    const params = [m, y];

    if (department) { query += ' AND d.name = ?'; params.push(department); }

    query += ' GROUP BY u.id, u.full_name, u.employee_id, d.name ORDER BY u.full_name';

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ msg: 'Server error' });
  }
};

// Admin: Update / Correct attendance record
const updateAttendanceRecord = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, is_late, notes, check_in_time, check_out_time } = req.body;

    const [existing] = await pool.query(
      'SELECT id, user_id, date, status FROM attendance WHERE id = ?',
      [id]
    );
    if (!existing.length) {
      return res.status(404).json({ msg: 'Attendance record not found' });
    }

    const record = existing[0];
    const updateFields = [];
    const params = [];

    if (status !== undefined) {
      updateFields.push('status = ?');
      params.push(status);
    }
    if (is_late !== undefined) {
      updateFields.push('is_late = ?');
      params.push(is_late ? 1 : 0);
    }
    if (notes !== undefined) {
      updateFields.push('notes = ?');
      params.push(notes);
    }
    if (check_in_time !== undefined) {
      updateFields.push('check_in_time = ?');
      params.push(check_in_time);
    }
    if (check_out_time !== undefined) {
      updateFields.push('check_out_time = ?');
      params.push(check_out_time);
    }

    if (updateFields.length > 0) {
      params.push(id);
      await pool.query(
        `UPDATE attendance SET ${updateFields.join(', ')} WHERE id = ?`,
        params
      );
    }

    // Extract month and year from attendance record date (e.g. 2026-08-06 or Date object)
    const dateStr = typeof record.date === 'string' ? record.date : record.date.toISOString().slice(0, 10);
    const [y, m] = dateStr.split('-');
    const month = parseInt(m, 10);
    const year = parseInt(y, 10);

    // Automatically recalculate payslip if payslip exists for this employee and period
    const payrollResult = await recalculatePayslipForUserMonth(record.user_id, month, year);

    const [updatedRows] = await pool.query('SELECT * FROM attendance WHERE id = ?', [id]);

    res.json({
      msg: 'Attendance record updated successfully',
      attendance: updatedRows[0],
      payroll_recalculated: payrollResult,
    });
  } catch (err) {
    console.error('Error updating attendance record:', err);
    res.status(500).json({ msg: 'Server error' });
  }
};

module.exports = {
  checkIn, checkOut,
  getEmployeeAttendance, getMyAttendanceSummary,
  getAllAttendance, getAttendanceSummary, getEmployeeMonthlySummary,
  updateAttendanceRecord,
};

