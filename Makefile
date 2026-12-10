.DEFAULT_GOAL := help

.PHONY: help install format format-check lint check-lines test test-filter test-integration test-integration-filter test-integration-coverage test-integration-performance test-module-integration-performance test-performance test-module-performance test-labels-performance postman-capture-responses postman-mock-test postman-mock-cli-test check clean report report-clean report-integration report-open docker-build docker-test docker-lint

help: ## Show available commands
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z0-9_-]+:.*## / {printf "  %-16s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

install: ## Install project dependencies
	pnpm install

format: ## Format project files with Prettier
	pnpm format

format-check: ## Check project formatting without modifying files
	pnpm format:check

lint: ## Run ESLint
	pnpm lint

check-lines: ## Enforce source, test, utility, and script line limits
	pnpm check:lines

test: ## Run offline Jest tests and generate coverage reports
	pnpm test:coverage

test-filter: ## Run tagged tests (unit by default) using FILTER arguments
	pnpm test:filter -- $(FILTER)

test-integration: ## Run opt-in live Trello integration tests
	pnpm test:integration

test-integration-filter: ## Run live integration tests matching FILTER tags
	pnpm test:integration:filter -- $(FILTER)

test-integration-coverage: ## Run safe live integration coverage
	pnpm test:integration:coverage

test-integration-performance: ## Run real Labels API performance integration tests
	pnpm test:integration:performance

test-module-integration-performance: ## Run module-configurable mock/live API performance integration
	MODULE=$(or $(MODULE),labels) pnpm test:module:integration:performance -- --module $(or $(MODULE),labels) $(if $(LIVE),--live,) $(if $(DELAY_MS),--delay-ms $(DELAY_MS),)

test-performance: ## Run bounded performance profiles for MODULE (default labels)
	MODULE=$(or $(MODULE),labels) pnpm test:performance -- --module $(or $(MODULE),labels) --profile $(or $(PROFILE),ramp-up)

test-module-performance: ## Alias for the generic module performance target
	@$(MAKE) --no-print-directory test-performance MODULE=$(or $(MODULE),labels) PROFILE=$(or $(PROFILE),ramp-up)

test-labels-performance: ## Backwards-compatible labels performance alias
	@$(MAKE) --no-print-directory test-performance MODULE=labels PROFILE=$(or $(PROFILE),ramp-up)

postman-capture-responses: ## Run the full Postman collection and save sanitized examples
	pnpm postman:capture-responses -- --live

postman-mock-test: ## Run Newman against the saved Postman examples without Trello access
	pnpm postman:mock-test

postman-mock-cli-test: ## Run Postman CLI against a hosted Postman Mock Server
	pnpm postman:mock-cli-test

report: ## Run the offline tests and build the Allure report into public/
	pnpm test:allure
	pnpm report:build

report-integration: ## Capture live integration results and rebuild the report
	pnpm integration:capture
	pnpm report:build

report-open: ## Serve the built report locally
	pnpm report:open

report-clean: ## Remove generated Allure and public report artifacts
	pnpm report:clean

check: ## Run all quality gates sequentially
	@$(MAKE) --no-print-directory format-check
	@$(MAKE) --no-print-directory lint
	@$(MAKE) --no-print-directory check-lines
	@$(MAKE) --no-print-directory test

docker-build: ## Build Docker Compose images
	docker compose build

docker-test: ## Run tests in Docker and extract coverage reports
	docker compose run --rm api-tests

docker-lint: ## Run ESLint in Docker
	docker compose run --rm lint

clean: ## Remove generated build artifacts and local caches
	rm -rf coverage reports allure-results allure-report public dist build .cache .pnpm-store node_modules/.cache