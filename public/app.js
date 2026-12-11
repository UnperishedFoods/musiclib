//gather variables
const form = document.getElementById('auth-form');
const codeInput = document.getElementById('access-code');
const statusText = document.getElementById('status');
const fileList = document.getElementById('file-list');

//convert raw bytes into readable MB or GB
function formatBytes(bytes) {
  if (!bytes) return '';
  const megabytes = bytes / (1024 * 1024);
  if (megabytes >= 1024) {
    return ` (${(megabytes / 1024).toFixed(2)} GB)`;
  }
  return ` (${megabytes.toFixed(1)} MB)`;
}

//open submission
form.addEventListener('submit', async (event) => {
  event.preventDefault();

  statusText.textContent = 'Checking access code...';
  statusText.classList.remove('error');
  fileList.hidden = true;
  fileList.innerHTML = '';

  const code = codeInput.value.trim();

  //defer private
  try {
    const response = await fetch('/api/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });

    const data = await response.json();

    //error or link
    if (!response.ok) {
      statusText.textContent = data.error || 'Access denied.';
      statusText.classList.add('error');
      return;
    }

    statusText.textContent = 'Unlocked. Links expire in 15 minutes:';
    data.files.forEach((file) => {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.href = file.url;
      link.textContent = file.name;

      li.appendChild(link);
      li.appendChild(document.createTextNode(formatBytes(file.size)));
      fileList.appendChild(li);
    });

    fileList.hidden = false;
    form.reset();
  } catch (err) {
    statusText.textContent = 'Connection error. Please try again.';
    statusText.classList.add('error');
  }
});