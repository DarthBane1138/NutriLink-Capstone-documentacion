import sys
from pathlib import Path

from selenium.webdriver.common.by import By

sys.path.insert(0, str(Path(__file__).resolve().parent))

from conftest import base_url, crear_driver
from paginas.login import LoginPage


def main():
    driver = crear_driver()
    try:
        LoginPage(driver, base_url()).abrir()
        visible = driver.find_element(By.ID, "emailLogin").is_displayed()
        print(f"Login abierto en {driver.current_url}. Campo de correo visible: {visible}")
        if not visible:
            return 1
    finally:
        driver.quit()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
