import re
from dataclasses import dataclass

import httpx

from .contracts import AgentError


@dataclass(frozen=True)
class Actor:
    id: str
    business_id: str
    permissions: frozenset[str]
    role: str = "MANAGER"

    def require(self, *permissions: str) -> None:
        if not self.permissions.issuperset(permissions):
            raise AgentError(403, "AI_FORBIDDEN", "Tài khoản chưa có quyền cho thao tác này.")


class Ikiot:
    def __init__(self, client: httpx.AsyncClient, authorization: str | None):
        if not authorization or not re.fullmatch(
            r"Bearer [A-Za-z0-9_-]{43}", authorization, re.IGNORECASE
        ):
            raise AgentError(401, "AUTH_REQUIRED", "Hãy đăng nhập iKiot.")
        self.client = client
        self.headers = {"Authorization": authorization}
        self.session_token = authorization.split(" ", 1)[1]

    async def request(self, method: str, route: str, *, params=None, body=None, headers=None) -> dict:
        try:
            response = await self.client.request(
                method, route, params=params, json=body, headers={**self.headers, **(headers or {})}
            )
        except httpx.RequestError as exc:
            raise AgentError(502, "IKIOT_UNAVAILABLE", "Không kết nối được API iKiot.") from exc
        try:
            payload = response.json()
        except ValueError:
            payload = {}
        if not response.is_success:
            status = response.status_code if 400 <= response.status_code < 500 else 502
            if status == 400 and isinstance(payload, dict) and payload.get("code") == "RESULT_TOO_LARGE":
                raise AgentError(400, "RESULT_TOO_LARGE", "Nguồn iKiot yêu cầu thu hẹp phạm vi dữ liệu.")
            message = {
                401: "Phiên đăng nhập iKiot đã hết hạn.",
                403: "Tài khoản chưa có quyền cho thao tác này.",
                404: "Không tìm thấy dữ liệu được yêu cầu.",
                409: "Trạng thái nghiệp vụ đã thay đổi. Hãy kiểm tra trên iKiot.",
                429: "iKiot đang giới hạn yêu cầu. Hãy thử lại sau.",
            }.get(status, "API iKiot chưa thể xử lý yêu cầu.")
            raise AgentError(status, "IKIOT_REJECTED", message)
        if not isinstance(payload, dict) or "data" not in payload:
            raise AgentError(502, "IKIOT_INVALID_RESPONSE", "Phản hồi API iKiot chưa hợp lệ.")
        return payload

    async def actor(self, roles: frozenset[str] = frozenset({"MANAGER"})) -> Actor:
        """Verify the session with iKiot. NestJS still scopes every later call by the same token,
        so allowing more roles only widens who may chat, never what data they can read."""
        user = (await self.request("GET", "auth/me"))["data"]
        role = (user.get("role") or {}).get("code")
        if role not in roles:
            message = "Trợ lý dành cho vai trò Quản lý." if roles == {"MANAGER"} else (
                "Trợ lý chưa được bật cho vai trò của bạn."
            )
            raise AgentError(403, "AI_FORBIDDEN", message)
        return Actor(user["id"], user["businessId"], frozenset(user["permissions"]), role)
