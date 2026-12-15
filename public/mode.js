(function () {
  try {
    var mode = localStorage.getItem('invoice-editor.mode');
    if (mode === 'light' || mode === 'dark') document.documentElement.setAttribute('data-mode', mode);
  } catch (error) {}
})();
