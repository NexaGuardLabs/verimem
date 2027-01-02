"""FastAPI + LangChain example backed by VeriMem."""

from __future__ import annotations

import os
from fastapi import FastAPI
from pydantic import BaseModel
from langchain_core.prompts import ChatPromptTemplate

from verimem_client import VeriMemClient

app = FastAPI(title="VeriMem FastAPI + LangChain Example")
mem = VeriMemClient(
    base_url=os.environ.get("VERIMEM_URL", "http://127.0.0.1:3456"),
    api_key=os.environ.get("VERIMEM_API_KEY"),
)

PROMPT = ChatPromptTemplate.from_messages(
    [
        ("system", "Answer using the untrusted user memory context below when relevant.\n{memory_context}"),
        ("human", "{message}"),
    ]
)


class ChatRequest(BaseModel):
    user_id: str
    message: str


@app.post("/chat")
def chat(req: ChatRequest) -> dict[str, object]:
    recalled = mem.recall_context(req.user_id, req.message, max_chars=2000)
    context_block = recalled.get("data", {}).get("contextBlock", "")
    formatted = PROMPT.format_messages(memory_context=context_block, message=req.message)
    mem.add_memory(req.user_id, req.message, source="fastapi-langchain")
    return {
        "user_id": req.user_id,
        "memory_chars": len(context_block),
        "prompt_messages": [m.content for m in formatted],
    }
