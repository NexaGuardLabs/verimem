# VeriMem Python FastAPI + LangChain Example

Zero-dependency `VeriMemClient` (`verimem_client.py`) plus a FastAPI + LangChain example (`app.py`).

## Run the VeriMem server

```bash
npx -y verimem serve
```

## Run the FastAPI + LangChain app

```bash
pip install fastapi uvicorn langchain-core pydantic
uvicorn app:app --reload
```

## Run the unit tests (standard library only)

```bash
python -m unittest discover -s examples/python-fastapi-langchain -p "test_*.py"
```
