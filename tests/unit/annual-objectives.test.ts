import { describe, it, expect } from 'vitest'
import Database from 'better-sqlite3'
import { SCHEMA_SQL, runMigrations, migrateAnnualObjectives } from '@/lib/database/schema'

const rows = (db: Database.Database) =>
  db.prepare('SELECT practitioner_id, year, amount FROM annual_objectives ORDER BY practitioner_id, year').all()

describe('objectifs par année', () => {
  it('reprend l’objectif 2026 à la mise à jour, même faite en 2027, et une seule fois', () => {
    const db = new Database(':memory:')
    db.exec(SCHEMA_SQL)
    runMigrations(db)
    db.exec('DROP TABLE annual_objectives')
    const add = db.prepare(
      "INSERT INTO practitioners (id, user_id, first_name, last_name, email, annual_revenue_objective, created_at) VALUES (?, ?, 'A', 'B', 'a@b.fr', ?, ?)",
    )
    add.run('ancien', 'u1', 60000, '2026-06-12 10:00:00')
    add.run('nouveau', 'u2', 40000, '2027-01-02 10:00:00')
    add.run('sans', 'u3', null, '2026-06-12 10:00:00')

    migrateAnnualObjectives(db, 2027)
    const expected = [
      { practitioner_id: 'ancien', year: 2026, amount: 60000 },
      { practitioner_id: 'ancien', year: 2027, amount: 60000 },
      { practitioner_id: 'nouveau', year: 2027, amount: 40000 },
    ]
    expect(rows(db)).toEqual(expected)

    db.exec("UPDATE practitioners SET annual_revenue_objective = 1 WHERE id = 'ancien'")
    migrateAnnualObjectives(db, 2027)
    expect(rows(db)).toEqual(expected)
  })
})
