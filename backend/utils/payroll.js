const { pool } = require('../config/database');

/**
 * Automatically recalculates payslip deduction and net salary for a given employee and pay period (month/year)
 * based on attendance records (half_day = 0.5 LOP, lop = 1.0 LOP).
 */
const recalculatePayslipForUserMonth = async (userId, month, year) => {
  try {
    const [payslips] = await pool.query(
      'SELECT id, gross_salary FROM payslips WHERE user_id = ? AND month = ? AND year = ?',
      [userId, month, year]
    );

    if (!payslips.length) {
      return { updated: false, reason: 'Payslip not yet generated for this period' };
    }

    // Get salary structure (fallback to existing payslip gross_salary if structure not set)
    const [salary] = await pool.query(
      'SELECT gross_salary FROM salary_structure WHERE user_id = ?',
      [userId]
    );
    const gross_salary = salary.length && salary[0].gross_salary != null
      ? Number(salary[0].gross_salary)
      : Number(payslips[0].gross_salary);

    // Calculate LOP days from attendance
    const [attendance] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN status = 'half_day' THEN 0.5 WHEN status = 'lop' THEN 1 ELSE 0 END), 0) AS lop_days
       FROM attendance
       WHERE user_id = ? AND MONTH(date) = ? AND YEAR(date) = ?`,
      [userId, month, year]
    );

    const lop_days = Number(attendance[0].lop_days) || 0;
    const perDaySalary = gross_salary / 30;
    const lop_deduction = parseFloat((lop_days * perDaySalary).toFixed(2));
    const net_salary = parseFloat(Math.max(0, gross_salary - lop_deduction).toFixed(2));

    await pool.query(
      `UPDATE payslips
       SET gross_salary = ?, lop_days = ?, lop_deduction = ?, net_salary = ?
       WHERE user_id = ? AND month = ? AND year = ?`,
      [gross_salary, lop_days, lop_deduction, net_salary, userId, month, year]
    );

    return {
      updated: true,
      user_id: userId,
      month,
      year,
      gross_salary,
      lop_days,
      lop_deduction,
      net_salary,
    };
  } catch (err) {
    console.error('Error recalculating payslip:', err);
    throw err;
  }
};

module.exports = { recalculatePayslipForUserMonth };
