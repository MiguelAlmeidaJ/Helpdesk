import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

interface ScheduledRow extends RowDataPacket { id: number }

export async function processDueScheduledAttendances(pool: Pool): Promise<number> {
  const connection = await pool.getConnection();
  let locked = false;
  try {
    const [lockRows] = await connection.query<RowDataPacket[]>(
      `SELECT GET_LOCK('allterus_atendimentos_agendados', 5) AS acquired`,
    );
    locked = Number(lockRows[0]?.['acquired']) === 1;
    if (!locked) return 0;
    const [rows] = await connection.execute<ScheduledRow[]>(
      `SELECT id FROM atendimentos
       WHERE status = 0 AND abertura <= NOW()
       ORDER BY abertura, id LIMIT 500`,
    );
    let activated = 0;
    for (const row of rows) {
      await connection.beginTransaction();
      try {
        const [result] = await connection.execute<ResultSetHeader>(
          'UPDATE atendimentos SET status = 1 WHERE id = ? AND status = 0 AND abertura <= NOW()',
          [row.id],
        );
        if (result.affectedRows === 1) {
          await connection.execute(
            `INSERT INTO interatividade
             (inter_tipo, inter_atd, inter_user, inter_data, inter_desc)
             VALUES (2, ?, NULL, NOW(), 'Atendimento agendado ativado automaticamente.')`,
            [row.id],
          );
          activated += 1;
        }
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      }
    }
    return activated;
  } finally {
    if (locked) await connection.query(`SELECT RELEASE_LOCK('allterus_atendimentos_agendados')`);
    connection.release();
  }
}
