#!/bin/bash
# Shell script to backup PostgreSQL database from Railway
# Usage: ./backup-database.sh

export PGPASSWORD="uMvrPxUmNOQxrPQXHDLCtavwHyjYWvLP"
DB_HOST="metro.proxy.rlwy.net"
DB_PORT="42650"
DB_USER="postgres"
DB_NAME="railway"

# Create backup directory if it doesn't exist
BACKUP_DIR="backups"
mkdir -p "$BACKUP_DIR"

# Generate backup filename with timestamp
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="$BACKUP_DIR/railway_backup_$TIMESTAMP.sql"

echo "Starting database backup..."
echo "Host: $DB_HOST"
echo "Database: $DB_NAME"
echo "Backup file: $BACKUP_FILE"

# Run pg_dump
if pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -F c -f "$BACKUP_FILE"; then
    FILE_SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
    echo ""
    echo "Backup completed successfully!"
    echo "Backup file: $BACKUP_FILE"
    echo "File size: $FILE_SIZE"
else
    echo ""
    echo "Backup failed!"
    exit 1
fi

# Unset password
unset PGPASSWORD

