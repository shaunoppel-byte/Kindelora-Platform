"""Explicit release scope; never convert a failed installed-App test into a pass."""
STRICT="FIRST_EXPANSION_NINE_PREVIEW_AND_PRODUCTION_FREE_HEADROOM_VERIFIED"
CONTENT="FIRST_EXPANSION_CONTENT_RELEASE_FREE_HEADROOM_VERIFIED_INSTALLED_APP_QA_DEFERRED"
def release_mode(confirmation):
    if confirmation==STRICT: return "full-installed-qa"
    if confirmation==CONTENT: return "content-release"
    raise ValueError("Explicit release scope and free-tier confirmation required")
def installed_required(mode):
    if mode not in ("full-installed-qa","content-release"): raise ValueError("Unknown release mode")
    return mode=="full-installed-qa"
