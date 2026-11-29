import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RegistrationDataCleanup } from "../RegistrationDataCleanup";

// Al cargar un estado posterior al registro, el borrador y la sesión del titular de ese token se
// borran del navegador; los de otros Magic Links no se tocan.

describe("RegistrationDataCleanup", () => {
  it("borra borrador y sesión del token y no dibuja nada", () => {
    localStorage.setItem("tripagent_registration_draft_tok", "{}");
    localStorage.setItem("tripagent_holder_tok", "{}");
    localStorage.setItem("tripagent_registration_draft_otro", "{}");

    const { container } = render(<RegistrationDataCleanup token="tok" />);

    expect(container).toBeEmptyDOMElement();
    expect(localStorage.getItem("tripagent_registration_draft_tok")).toBeNull();
    expect(localStorage.getItem("tripagent_holder_tok")).toBeNull();
    expect(localStorage.getItem("tripagent_registration_draft_otro")).toBe("{}");
  });
});
