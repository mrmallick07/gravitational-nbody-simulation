"""Execute each notebook under a separate Python kernel, preserving source on failure."""

from pathlib import Path
import nbformat
from nbclient import NotebookClient

folder = Path(__file__).resolve().parents[1] / "notebooks"
for file in sorted(folder.glob("*.ipynb")):
    print(file.name, flush=True)
    nb = nbformat.read(file, as_version=4)
    NotebookClient(
        nb,
        timeout=180,
        kernel_name="python3",
        resources={"metadata": {"path": str(folder)}},
    ).execute()
    nbformat.validate(nb)
    nbformat.write(nb, file)
