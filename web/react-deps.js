import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback
} from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import htm from "https://esm.sh/htm@3.1.1";
import * as Icons from "https://esm.sh/lucide-react@0.469.0?deps=react@18.3.1";

export const html = htm.bind(React.createElement);

export {
  React,
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  createRoot,
  Icons
};
