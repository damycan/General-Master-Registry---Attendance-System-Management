const SESSION_KEY = 'gnt_owner_session_token';

function showPanel(isUnlocked, label = '') {
  const lockScreen = document.getElementById('pinLockScreen');
  const portal = document.getElementById('portal');
  const bizTitle = document.getElementById('owner-biz');

  if (lockScreen) lockScreen.hidden = isUnlocked;
  if (portal) portal.classList.toggle('hidden', !isUnlocked);
  if (label && bizTitle) bizTitle.textContent = label;
}

function initOwnerAuth(boundClientId = '') {
  const badge = document.getElementById('tenantBadge');
  if (badge) {
    badge.textContent = boundClientId
      ? `Client: ${boundClientId} — enter your PIN to continue.`
      : 'Enter your PIN to continue.';
  }

  const savedToken = sessionStorage.getItem(SESSION_KEY);
  if (savedToken) {
    google.script.run
      .withSuccessHandler((res) => {
        if (res && res.ok) {
          showPanel(true, res.businessName || res.clientId);
          if (typeof loadOwnerDashboard === 'function') loadOwnerDashboard(savedToken);
        } else {
          sessionStorage.removeItem(SESSION_KEY);
          showPanel(false);
        }
      })
      .withFailureHandler(() => showPanel(false))
      .owner_verifySession(savedToken);
  } else {
    showPanel(false);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initOwnerAuth();

  const pinForm = document.getElementById('pinForm');
  if (pinForm) {
    pinForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const pinInput = document.getElementById('ownerPin');
      const errEl = document.getElementById('pinError');
      if (errEl) errEl.hidden = true;

      google.script.run
        .withSuccessHandler((res) => {
          if (!res || !res.ok) {
            if (errEl) {
              errEl.textContent = (res && res.error) || 'Could not unlock.';
              errEl.hidden = false;
            }
            return;
          }
          sessionStorage.setItem(SESSION_KEY, res.token);
          pinInput.value = '';
          showPanel(true, res.businessName || res.clientId);
          if (typeof loadOwnerDashboard === 'function') loadOwnerDashboard(res.token);
        })
        .withFailureHandler((err) => {
          if (errEl) {
            errEl.textContent = (err && err.message) || 'Server error.';
            errEl.hidden = false;
          }
        })
        .owner_loginWithPin(pinInput.value);
    });
  }

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      const token = sessionStorage.getItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      google.script.run.owner_logout(token);
      showPanel(false);
    });
  }
});
