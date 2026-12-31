# 0008. Containers, Prometheus, Loki and Grafana

**Status:** accepted, 2026-12-31

**Context.** The whole system must run with one command, and problems must be visible before users report them.

**Decision.** Docker Compose runs the site, and a `monitoring` profile adds Prometheus, Alertmanager, Loki, Alloy and Grafana. Services write JSON logs to standard output. Alloy reads them through a proxy that allows only the read calls it needs, because access to the Docker socket equals root on the host. Promtail reached end of life in March 2026.

Containers run as non-root with a read-only file system and no capabilities. Secrets are mounted as files.

**Not decided.** Where production runs. The images fit any container platform; Kubernetes files would be guesses until there is a cluster to test them on. Distributed tracing waits until there is more than one service in the path.
