import "@typespec/http";

using Http;

@service(#{ title: "Call Calendar" })
namespace CallCalendar;

model HealthResponse {
  status: "ok";
}

@route("/health")
@get
op healthCheck(): HealthResponse;
