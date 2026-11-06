# Local development only. This target destroys both local database volumes.
SHELL := /bin/bash

COMPOSE := docker compose -f infrastructure/local/compose.yaml
API_DIR := apps/api
BOOTSTRAP_DIR := infrastructure/local/.bootstrap
BOOTSTRAP_KEY := $(BOOTSTRAP_DIR)/service-account.json

.PHONY: reset

# Wipe Zitadel and registry PostgreSQL, recreate the databases, provision the
# local Zitadel project and web client, then apply the control schema to both
# the development and test databases.
reset:
	@test -f infrastructure/local/.env || { echo "missing infrastructure/local/.env"; exit 1; }
	@test -f $(API_DIR)/.env || { echo "missing $(API_DIR)/.env"; exit 1; }
	@echo "Resetting local Zitadel and registry databases..."
	@rm -f $(BOOTSTRAP_KEY) $(BOOTSTRAP_DIR)/login-client.pat
	$(COMPOSE) down --volumes --remove-orphans
	$(COMPOSE) up --detach --wait --wait-timeout 300
	@$(COMPOSE) cp zitadel-api:/zitadel/bootstrap/service-account.json $(BOOTSTRAP_KEY)
	@chmod 600 $(BOOTSTRAP_KEY)
	cd $(API_DIR) && bun scripts/bootstrap-local-zitadel.ts
	cd $(API_DIR) && bun run db:migrate
	cd $(API_DIR) && DATABASE_URL="$$(sed -n 's/^TEST_DATABASE_URL=//p' .env)" bun run db:migrate
	@echo "Done. bun run dev reloads the new Zitadel credentials automatically."
