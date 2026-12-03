if (typeof window !== "undefined" && window.tailwind) {
  window.tailwind.config = {
    theme: {
      extend: {
        fontFamily: {
          sans: ['"Plus Jakarta Sans"', "system-ui", "-apple-system", "sans-serif"],
          mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"]
        },
        colors: {
          retail: {
            50: "#EFF6FF",
            100: "#DBEAFE",
            600: "#1D4ED8",
            700: "#1E40AF",
            800: "#1E3A8A"
          }
        }
      }
    }
  };
}
