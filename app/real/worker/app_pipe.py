"""Ends this process when the app that started it ends, also when the app is killed.

The app holds the stdin of its Python processes open. When the app ends, that pipe closes. Windows only.
"""
import ctypes
import msvcrt
import os
import threading
import time
from ctypes import wintypes


def _watch():
    """Asks the pipe every half second whether its other end is still open.

    Not a blocking read: on Windows a read that waits on stdin can hold up other code of the same process that only
    asks what stdin is, such as a library being imported.
    """
    peek = ctypes.WinDLL("kernel32", use_last_error=True).PeekNamedPipe
    peek.argtypes = [wintypes.HANDLE, wintypes.LPVOID, wintypes.DWORD, wintypes.LPVOID, wintypes.LPVOID, wintypes.LPVOID]
    peek.restype = wintypes.BOOL
    pipe = msvcrt.get_osfhandle(0)
    while peek(pipe, None, 0, None, None, None):
        time.sleep(0.5)
    os._exit(0)


def end_with_the_app():
    threading.Thread(target=_watch, daemon=True).start()
