document.addEventListener('DOMContentLoaded', () => {
    
    // --- Loader Management ---
    const loader = document.querySelector('.loader-overlay');
    setTimeout(() => {
        loader.style.opacity = '0';
        setTimeout(() => {
            loader.style.display = 'none';
            triggerVisibleElements();
        }, 1000); 
    }, 1500);

    // --- Navbar Scroll Effect ---
    const navbar = document.querySelector('.navbar');
    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            navbar.classList.add('scrolled');
        } else {
            navbar.classList.remove('scrolled');
        }
    });

    // --- Three.js 3D Interactive Background ---
    const initThreeJS = () => {
        const canvas = document.getElementById('bg-canvas');
        if (!canvas) return;

        const scene = new THREE.Scene();
        // Deep space/blood-red fog to obscure distant particles
        scene.fog = new THREE.FogExp2(0x020202, 0.003);

        const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        camera.position.z = 50;

        const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setClearColor(0x020202, 1); // Dark background

        // Create a terrifying field of floating anomalies (particles)
        const particlesGeometry = new THREE.BufferGeometry();
        const particlesCount = 4000;
        const posArray = new Float32Array(particlesCount * 3);
        const colorsArray = new Float32Array(particlesCount * 3);

        const colorBlood = new THREE.Color(0xaa0000);
        const colorDark = new THREE.Color(0x221111);
        
        for(let i = 0; i < particlesCount * 3; i+=3) {
            // Spread particles
            posArray[i] = (Math.random() - 0.5) * 300;     // x range
            posArray[i+1] = (Math.random() - 0.5) * 300;   // y range
            posArray[i+2] = (Math.random() - 0.5) * 600;   // z depth

            // Mix colors randomly between deep crimson and dark void
            const mixedColor = colorBlood.clone().lerp(colorDark, Math.random());
            colorsArray[i] = mixedColor.r;
            colorsArray[i+1] = mixedColor.g;
            colorsArray[i+2] = mixedColor.b;
        }

        particlesGeometry.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
        particlesGeometry.setAttribute('color', new THREE.BufferAttribute(colorsArray, 3));

        const particlesMaterial = new THREE.PointsMaterial({
            size: 0.8,
            vertexColors: true,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending
        });

        const particleMesh = new THREE.Points(particlesGeometry, particlesMaterial);
        scene.add(particleMesh);

        // Mouse Interactivity
        let mouseX = 0;
        let mouseY = 0;
        const windowHalfX = window.innerWidth / 2;
        const windowHalfY = window.innerHeight / 2;

        document.addEventListener('mousemove', (event) => {
            mouseX = (event.clientX - windowHalfX);
            mouseY = (event.clientY - windowHalfY);
        });

        // Scroll Integration
        let scrollY = window.scrollY;
        window.addEventListener('scroll', () => {
            scrollY = window.scrollY;
        });

        // 3D Animation Loop
        const clock = new THREE.Clock();
        function animate() {
            requestAnimationFrame(animate);
            const elapsedTime = clock.getElapsedTime();

            // Smoothly move camera based on mouse (Parallax perspective shift)
            camera.position.x += (mouseX * 0.05 - camera.position.x) * 0.03;
            camera.position.y += (-mouseY * 0.05 - camera.position.y) * 0.03;
            camera.lookAt(scene.position);

            // Move particles toward the viewer for a flying sensation
            const positions = particleMesh.geometry.attributes.position.array;
            for(let i = 2; i < particlesCount * 3; i+=3) {
                positions[i] += 0.3; // Speed of approach
                if (positions[i] > 50) {
                    positions[i] = -550; // Wrap around to the back
                }
            }
            particleMesh.geometry.attributes.position.needsUpdate = true;

            // Twist the particle field slightly based on scroll position
            particleMesh.rotation.y = scrollY * 0.0003;
            particleMesh.rotation.z = scrollY * 0.0002;
            
            // Add a subtle, constant disturbing rotation
            particleMesh.rotation.x = Math.sin(elapsedTime * 0.1) * 0.1;

            renderer.render(scene, camera);
        }
        animate();

        // Handle Resizing
        window.addEventListener('resize', () => {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        });
    };

    // Initialize 3D on load
    initThreeJS();

    // --- Intersection Observer for Scroll Animations ---
    const revealElements = document.querySelectorAll('.scroll-reveal, .reveal-text');
    
    const revealOptions = {
        threshold: 0.15,
        rootMargin: "0px 0px -50px 0px"
    };

    const revealOnScroll = new IntersectionObserver(function(entries, observer) {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('in-view');
                observer.unobserve(entry.target); 
            }
        });
    }, revealOptions);

    revealElements.forEach(el => {
        revealOnScroll.observe(el);
    });

    function triggerVisibleElements() {
        const windowHeight = window.innerHeight || document.documentElement.clientHeight;
        revealElements.forEach(el => {
            const rect = el.getBoundingClientRect();
            if (rect.top <= (windowHeight - 50)) {
                el.classList.add('in-view');
            }
        });
    }

    // --- Interactive 3D Card Tilt ---
    const cards = document.querySelectorAll('.horror-card');
    
    cards.forEach(card => {
        card.addEventListener('mousemove', (e) => {
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left; // x position within the element
            const y = e.clientY - rect.top;  // y position within the element
            
            const centerX = rect.width / 2;
            const centerY = rect.height / 2;
            
            // Calculate tilt degrees (max 15 deg)
            const rotateX = ((y - centerY) / centerY) * -15;
            const rotateY = ((x - centerX) / centerX) * 15;
            
            card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(1.02, 1.02, 1.02)`;
            card.style.transition = 'none'; // remove transition for smooth tracking
        });
        
        card.addEventListener('mouseleave', () => {
            card.style.transform = `perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)`;
            card.style.transition = 'transform 0.5s ease, box-shadow 0.5s ease'; // restore transition
        });
        
        card.addEventListener('mouseenter', () => {
            card.style.transition = 'transform 0.1s ease'; // brief transition on enter
        });
    });

});
