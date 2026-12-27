def test_subtask_one_level_only(client):
    def add(title, **more):
        return client.post("/api/tasks", json={"title": title, **more})

    a = add("a").json()
    b = add("b", parent=a["id"]).json()
    assert b["parent"] == a["id"]
    assert add("c", parent=b["id"]).status_code == 400                      # no subtask of a subtask
    assert client.patch(f"/api/tasks/{a['id']}", json={"parent": a["id"]}).status_code == 400
    assert add("d", parent="t_none").status_code == 400
    other = add("other").json()
    assert client.patch(f"/api/tasks/{a['id']}", json={"parent": other["id"]}).status_code == 400  # it has its own
    assert client.patch(f"/api/tasks/{b['id']}", json={"parent": None}).json()["parent"] is None
