(function () {
  try {
    var lang = localStorage.getItem('dcms_lang');
    if (lang !== 'ar' && lang !== 'en') {
      var m = document.cookie.match(/(?:^|; )\.AspNetCore\.Culture=([^;]+)/);
      if (m) {
        var decoded = decodeURIComponent(m[1]);
        lang = /uic=ar|c=ar/i.test(decoded) ? 'ar' : 'en';
      }
    }
    var isAr = lang === 'ar';
    document.documentElement.lang = isAr ? 'ar' : 'en';
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';
  } catch (e) {}
})();
