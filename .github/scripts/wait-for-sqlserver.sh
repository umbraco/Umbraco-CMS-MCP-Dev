#!/usr/bin/env bash
# Block until the SQL Server container started by "Start SQL Server
# (background)" accepts queries. The `docker run` itself may still be pulling
# the image when this starts, so first wait for the container to exist.
set -uo pipefail

for i in $(seq 1 90); do
  if docker exec sqlserver /opt/mssql-tools18/bin/sqlcmd \
      -S localhost -U sa -P Moloko99 -C -Q 'SELECT 1' >/dev/null 2>&1; then
    echo "SQL Server ready after ~$((i * 2))s of waiting"
    exit 0
  fi
  sleep 2
done

echo "SQL Server not ready. docker run output:"
cat /tmp/sqlserver-start.log || true
echo "Container logs:"
docker logs sqlserver 2>&1 | tail -40 || true
exit 1
