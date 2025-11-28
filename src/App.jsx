import { useState, useEffect } from "react";
import { supabase } from "./supabase-client";
import "./App.css";

export default function App() {

  const tableName = import.meta.env.VITE_TABLE_NAME;
  const storageName = import.meta.env.VITE_STORAGE_NAME;

  const [tasks, setTasks] = useState([]);
  const [newTask, setNewTask] = useState({ title: "", description: "" });
  const [taskImage, setTaskImage] = useState(null);
  const [taskVideo, setTaskVideo] = useState(null);

  const [editDescriptions, setEditDescriptions] = useState({});  
  // example: { 1: "text for task 1", 2: "text for task 2" }

  useEffect(() => {
    const init = async () => {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) console.error("Auth error:", error.message);
      else console.log("✅ Anonymous session active");
    };
    init();
  }, []);

  const uploadFile = async (file, folder) => {
    try {
      const filePath = `${folder}/${Date.now()}-${file.name}`;

      const { error: uploadError } = await supabase.storage
        .from(storageName)
        .upload(filePath, file, { upsert: true });

      if (uploadError) {
        console.error("❌ Upload error:", uploadError.message);
        return null;
      }

      const { data } = supabase.storage.from(storageName).getPublicUrl(filePath);

      return data?.publicUrl ?? null;
    } catch (err) {
      console.error("Unexpected upload error:", err);
      return null;
    }
  };

  const createTask = async (e) => {
    e.preventDefault();

    let imageUrl = taskImage ? await uploadFile(taskImage, "images") : null;
    let videoUrl = taskVideo ? await uploadFile(taskVideo, "videos") : null;

    const { error } = await supabase.from(tableName).insert([
      {
        title: newTask.title,
        description: newTask.description,
        image_url: imageUrl,
        video_url: videoUrl,
      },
    ]);

    if (error) {
      console.error("❌ Insert error:", error.message);
    } else {
      console.log("✅ Task added!");
      setNewTask({ title: "", description: "" });
      setTaskImage(null);
      setTaskVideo(null);
      fetchTasks();
    }
  };

  const fetchTasks = async () => {
    const { data, error } = await supabase
      .from(tableName)
      .select("*")
      .order("id", { ascending: false });

    if (!error) setTasks(data);
  };

  const updateTask = async (id) => {
    const desc = editDescriptions[id] || "";

    const { error } = await supabase
      .from(tableName)
      .update({ description: desc })
      .eq("id", id);

    if (error) console.error("Update error:", error.message);
    else {
      console.log("✅ Task updated");
      fetchTasks();
    }
  };

  const deleteTask = async (id) => {
    if (!window.confirm("Delete this task?")) return;

    const { error } = await supabase
      .from(tableName)
      .delete()
      .eq("id", id);

    if (!error) {
      console.log("✅ Task deleted");
      fetchTasks();
    }
  };

  useEffect(() => {
    fetchTasks();

    const channel = supabase
      .channel("tasks-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: tableName }, fetchTasks)
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, []);

  return (
    <div className="App-Container">
      <h2>Task Image & Video</h2>

      <form onSubmit={createTask}>
        <input
          type="text"
          placeholder="Title Here"
          value={newTask.title}
          onChange={(e) =>
            setNewTask((prev) => ({ ...prev, title: e.target.value }))
          }
          required
        />

        <textarea
          placeholder="Description Here"
          value={newTask.description}
          onChange={(e) =>
            setNewTask((prev) => ({ ...prev, description: e.target.value }))
          }
          required
        />

        <input type="file" accept="image/*" onChange={(e) => setTaskImage(e.target.files[0])} required />
        <input type="file" accept="video/*" onChange={(e) => setTaskVideo(e.target.files[0])} required />

        <button type="submit">Add Task</button>
      </form>

      <ul>
        {tasks.map((task) => (
          <li key={task.id}>
            <h1>{task.title}</h1>
            <p>{task.description}</p>

            {task.image_url && (
              <img
                src={task.image_url}
                alt="Uploaded"
                width="320"
                style={{ borderRadius: "10px", marginTop: "10px" }}
              />
            )}

            {task.video_url && (
              <video
                src={task.video_url}
                controls
                width="320"
                style={{ borderRadius: "10px", marginTop: "10px" }}
              />
            )}

            <textarea
              placeholder="Edit description"
              value={editDescriptions[task.id] || ""}
              onChange={(e) =>
                setEditDescriptions((prev) => ({
                  ...prev,
                  [task.id]: e.target.value,
                }))
              }
            />

            <button onClick={() => updateTask(task.id)}>Update</button>
            <button onClick={() => deleteTask(task.id)}>Delete</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
