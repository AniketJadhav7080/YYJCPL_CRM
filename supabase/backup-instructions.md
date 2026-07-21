# Database Backup Guide

## Option 1: Supabase Dashboard (Manual, No Cost)
1. Go to [Supabase Dashboard](https://supabase.com/dashboard/project/cvjpbcmvbpdwwqcrmebd)
2. Navigate to **Database** → **Backups**
3. Click **Create Backup** or download latest backup
4. Backups are retained for 7 days on Pro plan

## Option 2: PG Dump (Automated via Script)
Create a `.pgpass` file or use environment variables:

```bash
pg_dump \
  --host=aws-0-ap-south-1.pooler.supabase.com \
  --port=5432 \
  --username=postgres.cvjpbcmvbpdwwqcrmebd \
  --dbname=postgres \
  --no-password \
  > backup_$(date +%Y%m%d_%H%M%S).sql
```

Set the password via `PGPASSWORD` env var or `.pgpass`.

## Option 3: GitHub Actions (Recommended — Automated Weekly)
Create `.github/workflows/backup.yml` in the repo root:

```yaml
name: Database Backup
on:
  schedule:
    - cron: '0 2 * * 0'  # Every Sunday at 2 AM
  workflow_dispatch:      # Manual trigger

jobs:
  backup:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Backup database
        run: |
          pg_dump \
            --host=${{ secrets.SUPABASE_DB_HOST }} \
            --port=5432 \
            --username=${{ secrets.SUPABASE_DB_USER }} \
            --dbname=postgres \
            --no-password \
            > backup.sql
      - name: Upload backup
        uses: actions/upload-artifact@v4
        with:
          name: db-backup-${{ github.run_id }}
          path: backup.sql
          retention-days: 30
```

### Required GitHub Secrets:
- `SUPABASE_DB_HOST`: `aws-0-ap-south-1.pooler.supabase.com`
- `SUPABASE_DB_USER`: `postgres.cvjpbcmvbpdwwqcrmebd`
- `SUPABASE_DB_PASSWORD`: your Supabase project password

Find credentials in: Supabase Dashboard → Project Settings → Database → Connection string
