\set ON_ERROR_STOP on
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT (SELECT count(*) FROM donors) AS donors,
       (SELECT count(*) FROM pledges) AS pledges,
       (SELECT count(*) FROM payments) AS payments,
       (SELECT count(*) FROM audit_logs) AS audit_logs;
WITH live AS (
  SELECT p.id, p.pledged_amount_paise
  FROM pledges p JOIN donors d ON d.id = p.donor_id
  JOIN donation_categories c ON c.id = p.category_id
  JOIN sites s ON s.id = c.site_id
  WHERE p.deleted_at IS NULL AND d.deleted_at IS NULL
    AND c.deleted_at IS NULL AND s.deleted_at IS NULL
), received AS (
  SELECT amount_paise, payment_date FROM payments JOIN live ON live.id = payments.pledge_id
  WHERE voided_at IS NULL AND deleted_at IS NULL
)
SELECT (SELECT coalesce(sum(pledged_amount_paise), 0) FROM live) AS total_pledged_paise,
       coalesce(sum(amount_paise), 0) AS total_received_paise,
       max(payment_date) AS latest_payment_date
FROM received;
COMMIT;
