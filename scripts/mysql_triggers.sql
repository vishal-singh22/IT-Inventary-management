-- ─────────────────────────────────────────────────────────────────────────────
-- IT Inventory — MySQL Triggers & Normalization Guards
-- Run AFTER the app has created its tables (i.e. after first startup).
-- Usage: mysql -u root -p it_inventory < scripts/mysql_triggers.sql
-- ─────────────────────────────────────────────────────────────────────────────

USE it_inventory;

-- ═══════════════════════════════════════════════════════════════════════════════
-- TRIGGER 1: After INSERT on assignments
--   → decrement quantity_available, increment quantity_assigned
--   → Enforces ACID: assignment and inventory update happen in same transaction
-- ═══════════════════════════════════════════════════════════════════════════════
DROP TRIGGER IF EXISTS trg_assignment_insert;
DELIMITER $$
CREATE TRIGGER trg_assignment_insert
AFTER INSERT ON assignments
FOR EACH ROW
BEGIN
  IF NEW.is_active = 1 THEN
    UPDATE hardware
       SET quantity_available = quantity_available - 1,
           quantity_assigned  = quantity_assigned  + 1
     WHERE id = NEW.hardware_id
       AND quantity_available > 0;

    -- If the UPDATE affected 0 rows (no stock), the app-layer already guards this,
    -- but this is a safety net at the DB level.
  END IF;
END$$
DELIMITER ;


-- ═══════════════════════════════════════════════════════════════════════════════
-- TRIGGER 2: After UPDATE on assignments (is_active 1→0 = return)
--   → increment quantity_available, decrement quantity_assigned
-- ═══════════════════════════════════════════════════════════════════════════════
DROP TRIGGER IF EXISTS trg_assignment_return;
DELIMITER $$
CREATE TRIGGER trg_assignment_return
AFTER UPDATE ON assignments
FOR EACH ROW
BEGIN
  -- Device returned
  IF OLD.is_active = 1 AND NEW.is_active = 0 THEN
    UPDATE hardware
       SET quantity_available = quantity_available + 1,
           quantity_assigned  = GREATEST(0, quantity_assigned - 1)
     WHERE id = NEW.hardware_id;
  END IF;
END$$
DELIMITER ;


-- ═══════════════════════════════════════════════════════════════════════════════
-- TRIGGER 3: After DELETE on assignments (hard delete path)
--   → if the assignment was active, restore quantity
-- ═══════════════════════════════════════════════════════════════════════════════
DROP TRIGGER IF EXISTS trg_assignment_delete;
DELIMITER $$
CREATE TRIGGER trg_assignment_delete
AFTER DELETE ON assignments
FOR EACH ROW
BEGIN
  IF OLD.is_active = 1 THEN
    UPDATE hardware
       SET quantity_available = quantity_available + 1,
           quantity_assigned  = GREATEST(0, quantity_assigned - 1)
     WHERE id = OLD.hardware_id;
  END IF;
END$$
DELIMITER ;


-- ═══════════════════════════════════════════════════════════════════════════════
-- VIEW: hardware_stock_health
--   Surfaces items where quantity_available + quantity_assigned != quantity_total
--   (drift detection — should always return 0 rows in a healthy system)
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE VIEW hardware_stock_health AS
SELECT
    h.id,
    h.name,
    h.category,
    h.quantity_total,
    h.quantity_available,
    h.quantity_assigned,
    (h.quantity_available + h.quantity_assigned)         AS computed_used,
    (h.quantity_total - h.quantity_available - h.quantity_assigned) AS drift,
    COUNT(a.id)                                           AS active_assignment_count
FROM hardware h
LEFT JOIN assignments a ON a.hardware_id = h.id AND a.is_active = 1
GROUP BY h.id
HAVING
    drift <> 0
    OR active_assignment_count <> h.quantity_assigned;


-- ═══════════════════════════════════════════════════════════════════════════════
-- STORED PROCEDURE: sp_reconcile_quantities
--   Fixes drift between quantity_assigned and actual active assignment rows.
--   Run manually if data is imported outside the app (e.g. direct SQL inserts).
--   Usage: CALL sp_reconcile_quantities();
-- ═══════════════════════════════════════════════════════════════════════════════
DROP PROCEDURE IF EXISTS sp_reconcile_quantities;
DELIMITER $$
CREATE PROCEDURE sp_reconcile_quantities()
BEGIN
    -- Step 1: Reset quantity_assigned to actual count of active assignments
    UPDATE hardware h
    JOIN (
        SELECT hardware_id, COUNT(*) AS actual_assigned
        FROM assignments
        WHERE is_active = 1
        GROUP BY hardware_id
    ) a ON a.hardware_id = h.id
    SET h.quantity_assigned = a.actual_assigned,
        -- quantity_available = total - what's actually out
        h.quantity_available = GREATEST(0, h.quantity_total - a.actual_assigned);

    -- Step 2: Items with 0 active assignments but quantity_assigned > 0
    UPDATE hardware h
    LEFT JOIN (
        SELECT hardware_id FROM assignments WHERE is_active = 1 GROUP BY hardware_id
    ) a ON a.hardware_id = h.id
    SET h.quantity_assigned  = 0,
        h.quantity_available = h.quantity_total
    WHERE a.hardware_id IS NULL AND h.quantity_assigned <> 0;

    SELECT 'Reconciliation complete. Check hardware_stock_health view for remaining drift.' AS status;
END$$
DELIMITER ;


SELECT 'Triggers, stock health view, and reconcile procedure created successfully.' AS status;
