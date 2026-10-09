export default function FloatingOrbs() {
  return (
    <>
      <div className="absolute top-20 left-10 w-20 h-20 bg-accent rounded-full opacity-10 animate-float" />
      <div className="absolute top-40 right-20 w-16 h-16 bg-ink rounded-full opacity-5 animate-float-delayed" />
      <div className="absolute bottom-20 left-1/4 w-12 h-12 bg-accent rounded-full opacity-10 animate-float-slow" />
    </>
  );
}
