.DEFAULT_GOAL := help

.PHONY: help install test test-cov lint format check docker-build docker-test docker-lint clean

help: ## Show available commands
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z0-9_-]+:.*## / {printf "  %-16s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

install: ## Install dependencies from the frozen pnpm lockfile
	pnpm install --frozen-lockfile

test: ## Run the Jest test suite
	pnpm test

test-cov: ## Run Jest and generate coverage reports
	pnpm test:coverage

lint: ## Run ESLint
	pnpm lint

format: ## Format project files with Prettier
	pnpm format

check: ## Run lint and tests
	pnpm lint
	pnpm test

docker-build: ## Build Docker Compose images
	docker compose build

docker-test: ## Run tests in Docker and extract coverage reports
	docker compose run --rm api-tests

docker-lint: ## Run ESLint in Docker
	docker compose run --rm lint

clean: ## Remove generated local test/dependency data and this project's Docker resources
	rm -rf coverage node_modules
	docker compose down --volumes --remove-orphans
