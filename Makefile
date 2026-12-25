.PHONY: setup frontend scheduler test
setup:
	python3 -m venv .venv
	.venv/bin/pip install -r scheduler/requirements.txt
	npm install
frontend:
	npm run dev
scheduler:
	./scheduler/start.sh
test:
	.venv/bin/pytest -q scheduler/tests
